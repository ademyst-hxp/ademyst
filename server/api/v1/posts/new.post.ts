import { useDb } from "#server/db";
import { notifications } from "#server/db/schema/inbox";
import { profiles } from "#server/db/schema/profiles";
import { posts, postsFlags } from "#server/db/schema/interactions";
import { follows } from "#server/db/schema/relations";
import { eq, inArray, sql } from "drizzle-orm";

import { generateHexId } from "#server/utils/ids";
import { normalizeId } from "#server/utils/normalizers/ids";
import { retrieveCleanPost } from "~~/server/utils/converters/interactions";
import { requireAuth } from "~~/server/utils/middleware/auth";
import {
	normalizeOptionalText,
	normalizeVisibility,
} from "~~/server/utils/normalizers/interactions";
import { getPostSpecs, getHashtagsFromContent } from "~~/shared/utils/interactions";

import type { PostFlag } from "~~/shared/models/interactions";

import type { H3Event } from "h3";

type PostFlagType = Exclude<
	PostFlag["type"],
	"reported" | "spam" | "misinformation" | "suspicious"
>;
type FlagsPayload = Record<PostFlagType, boolean>;

const validTypes: PostFlagType[] = ["NFE", "AI", "joke", "suicide"];

function validateFlagsPayload(payload: any): FlagsPayload {
	if (!payload) {
		throw createError({
			statusCode: 400,
			statusMessage: "Missing payload",
		});
	}

	const flags: FlagsPayload = validTypes.reduce((acc, type) => {
		if (typeof payload?.[type] !== "boolean") {
			throw createError({
				statusCode: 400,
				statusMessage: `Invalid value for flag type "${type}"`,
			});
		}

		acc[type] = Boolean(payload?.[type]);
		return acc;
	}, {} as FlagsPayload);

	return flags;
}

const validatePayload = (
	payload: any,
	specs: {
		max_length: number;
	},
	profileLevel: number,
): {
	parentId: string | null;
	quoteId: string | null;
	content: string;
	visibility: PostVisibility;
	curated: boolean;
	flag_entries: FlagsPayload;
} => {
	if (!payload) {
		throw createError({
			statusCode: 400,
			statusMessage: "Missing payload",
		});
	}

	const parentId = normalizeId(payload?.parentId) || null;
	const quoteId = normalizeId(payload?.quoteId) || null;
	const content = normalizeOptionalText(payload?.content);
	const visibility = normalizeVisibility(payload?.visibility) || "everyone";

	if (payload?.parentId && !parentId) {
		throw createError({
			statusCode: 400,
			statusMessage: "Invalid parent post id",
		});
	}

	if (payload?.quoteId && !quoteId) {
		throw createError({
			statusCode: 400,
			statusMessage: "Invalid quote post id",
		});
	}

	if (payload?.curated !== undefined && typeof payload.curated !== "boolean") {
		throw createError({
			statusCode: 400,
			statusMessage: "Invalid curated value",
		});
	}

	const curated = payload?.curated ?? (parentId === null && profileLevel >= 3);

	if (curated && profileLevel < 3) {
		throw createError({
			statusCode: 403,
			statusMessage: "Your account level does not allow curated posts",
		});
	}

	if (!content) {
		throw createError({
			statusCode: 400,
			statusMessage: "Missing content field",
		});
	}

	if (content.length > specs.max_length) {
		throw createError({
			statusCode: 400,
			statusMessage: `Post content exceeds maximum length of ${specs.max_length} characters`,
		});
	}

	const flag_entries = validateFlagsPayload(payload?.flags);

	return { parentId, quoteId, content, visibility, curated, flag_entries };
};

/**
 * Id du post racine à attribuer à une réponse. Remonte la chaîne des parents
 * si le parent est une ancienne réponse dont le rootId n'est pas renseigné.
 */
async function resolveRootId(
	db: ReturnType<typeof useDb>,
	parent: typeof posts.$inferSelect,
): Promise<string> {
	if (!parent.parentId) return parent.id;
	if (parent.rootId) return parent.rootId;

	const [root] = await db.execute<{ id: string }>(sql`
		with recursive ancestors as (
			select id, parent_id from ${posts} where id = ${parent.parentId}
			union all
			select p.id, p.parent_id
			from ${posts} as p
			join ancestors as a on p.id = a.parent_id
		)
		select id from ancestors where parent_id is null
	`);

	if (!root) {
		throw createError({
			statusCode: 500,
			statusMessage: "Failed to resolve root post",
		});
	}

	return root.id;
}

export default defineEventHandler(async (event: H3Event) => {
	const db = useDb(event);

	const identity = await requireAuth(event, { min_level: 2 });

	const body = await readBody(event);
	const specs = getPostSpecs(identity.profile.level);

	const { parentId, quoteId, content, visibility, curated, flag_entries } =
		validatePayload(body, specs, identity.profile.level);

	const [parentPost] = parentId
		? await db.select().from(posts).where(eq(posts.id, parentId)).limit(1)
		: [null];

	if (parentId && !parentPost) {
		throw createError({
			statusCode: 404,
			statusMessage: "Parent post not found",
		});
	}

	const [quotePost] = quoteId
		? await db.select().from(posts).where(eq(posts.id, quoteId)).limit(1)
		: [null];

	if (quoteId && !quotePost) {
		throw createError({
			statusCode: 404,
			statusMessage: "Quote post not found",
		});
	}

	const id = generateHexId();

	const [createdPost] = await db
		.insert(posts)
		.values({
			id,
			profileId: identity.profileId,
			parentId,
			quoteId,
			rootId: parentPost ? await resolveRootId(db, parentPost) : null,
			depth: parentPost ? parentPost.depth + 1 : 0,
			content,
			visibility,
			curated,
		})
		.returning();

	if (!createdPost) {
		throw createError({
			statusCode: 500,
			statusMessage: "Failed to create post",
		});
	}

	// Handle hashtags
	const hashtagList = getHashtagsFromContent(createdPost.content).map((tag) => tag.toLowerCase());

	if (hashtagList.length > 0) {
		await upsertTagsForPost(event, createdPost, {
			NFE: flag_entries.NFE,
			irrelevant: false,
			suicide: flag_entries.suicide,
		}, hashtagList);
	}

	// Handle flags
	const rawFlags = await db
		.select()
		.from(postsFlags)
		.where(eq(postsFlags.postId, createdPost.id));

	const flagsToUpdate: Record<PostFlagType, "add" | "remove" | "nothing"> = {
		...validTypes.reduce(
			(acc, type) => {
				if (
					flag_entries[type] &&
					!rawFlags.some((flag) => flag.type === type)
				) {
					acc[type] = "add";
				} else if (
					!flag_entries[type] &&
					rawFlags.some((flag) => flag.type === type)
				) {
					acc[type] = "remove";
				} else {
					acc[type] = "nothing";
				}

				return acc;
			},
			{} as Record<PostFlagType, "add" | "remove" | "nothing">,
		),
	};

	for (const type of validTypes) {
		if (flagsToUpdate[type] === "add") {
			await db.insert(postsFlags).values({
				postId: createdPost.id,
				type: type,
			});
		} // cannot remove
	}

	// Notify the authors of referenced posts, except the current author.
	const referencedPostIds = [
		...new Set(
			[parentId, quoteId].filter((postId): postId is string => postId !== null),
		),
	];
	if (referencedPostIds.length > 0) {
		const referencedPosts = await db
			.select({
				id: posts.id,
				profileId: posts.profileId,
				accountId: profiles.accountId,
			})
			.from(posts)
			.innerJoin(profiles, eq(profiles.id, posts.profileId))
			.where(inArray(posts.id, referencedPostIds));

		const notificationsToInsert = referencedPosts
			.filter(({ profileId }) => profileId !== identity.profileId)
			.map(({ id: referencedPostId, profileId, accountId }) => ({
				accountId,
				profileId,
				actorId: identity.profileId,
				postId: createdPost.id,
				type:
					referencedPostId === quoteId
						? ("interaction.quote" as const)
						: ("interaction.reply" as const),
				data: {},
			}));

		if (notificationsToInsert.length > 0) {
			await db.insert(notifications).values(notificationsToInsert);
		}
	}

	// Notify followers of the author if the post is public (not "me" or "friends")
	if (curated && visibility !== "me" && visibility !== "friends") {
		const followers = await db
			.select({ profileId: follows.followerId, accountId: profiles.accountId })
			.from(follows)
			.innerJoin(profiles, eq(profiles.id, follows.followerId))
			.where(eq(follows.followingId, identity.profileId));

		if (followers.length > 0) {
			await db.insert(notifications).values(
				followers.map(({ profileId, accountId }) => ({
					accountId,
					profileId,
					actorId: identity.profileId,
					postId: createdPost.id,
					type: "content.post" as const,
					data: {},
				})),
			);
		}
	}

	const post = await retrieveCleanPost(event, identity, createdPost);

	return {
		status: "ok",
		data: post,
	};
});
