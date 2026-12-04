import { useDb } from "#server/db";
import { attachments } from "#server/db/schema/drive";
import { posts, postsFlags } from "#server/db/schema/interactions";
import { eq } from "drizzle-orm";

import { normalizeId } from "#server/utils/normalizers/ids";
import { retrieveCleanPost } from "~~/server/utils/converters/interactions";
import { requireAuth } from "~~/server/utils/middleware/auth";
import { normalizeOptionalText, normalizeVisibility } from "~~/server/utils/normalizers/interactions";

import { PostVisibility, PostFlag } from "~~/shared/models/interactions";

import { createError, readBody } from "h3";
import { type H3Event } from "h3";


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
	content: string | undefined;
	visibility: PostVisibility | undefined;
	curated: boolean | undefined;
	flag_entries: FlagsPayload;
} => {
	if (!payload) {
		throw createError({
			statusCode: 400,
			statusMessage: "Missing payload",
		});
	}

	const content = normalizeOptionalText(payload?.content) || undefined;
	const visibility = normalizeVisibility(payload?.visibility) || undefined;
	if (payload?.curated !== undefined && typeof payload.curated !== "boolean") {
		throw createError({
			statusCode: 400,
			statusMessage: "Invalid curated value",
		});
	}

	if (payload?.curated === true && profileLevel < 3) {
		throw createError({
			statusCode: 403,
			statusMessage: "Your account level does not allow curated posts",
		});
	}

	if (content && content.length > specs.max_length) {
		throw createError({
			statusCode: 400,
			statusMessage: `Post content exceeds maximum length of ${specs.max_length} characters`,
		});
	}

	const flag_entries = validateFlagsPayload(payload?.flags);

	return { content, visibility, curated: payload?.curated, flag_entries };
};

export default defineEventHandler(async (event: H3Event) => {
	const db = useDb(event);

	const identity = await requireAuth(event, { min_level: 2 });

	const body = await readBody(event);
	const id = normalizeId(event.context.params?.id);

	if (!id) {
		throw createError({
			statusCode: 400,
			statusMessage: "Invalid post id",
		});
	}

	const specs = getPostSpecs(identity.profile.level);

	let [candidate] = await db.select()
		.from(posts)
		.where(eq(posts.id, id));

	if (!candidate) {
		throw createError({
			statusCode: 404,
			statusMessage: "Post not found",
		});
	}

	if (candidate.profileId !== identity.profileId) {
		throw createError({
			statusCode: 403,
			statusMessage: "You are not allowed to edit this post",
		});
	}

	const { content, visibility, curated, flag_entries } = validatePayload(
		body,
		specs,
		identity.profile.level,
	);


	// Handle flags
	const rawFlags = await db
		.select()
		.from(postsFlags)
		.where(eq(postsFlags.postId, candidate.id));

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
				postId: candidate.id,
				type: type,
			});
		} // cannot remove
	}

	// Update post content and visibility
	let updatedAt = undefined;
	if (content) updatedAt = new Date();

	const [editedPost] = await db
		.update(posts)
		.set({
			content,
			visibility,
			curated,
			updatedAt,
		})
		.where(eq(posts.id, id))
		.returning();

	if (!editedPost) {
		throw createError({
			statusCode: 500,
			statusMessage: "Failed to edit post",
		});
	}

	// Handle hashtags
	const hashtagList = getHashtagsFromContent(editedPost.content).map((tag) => tag.toLowerCase());

	if (hashtagList.length > 0) {
		await upsertTagsForPost(event, editedPost, {
			NFE: flag_entries.NFE,
			irrelevant: false,
			suicide: flag_entries.suicide,
		}, hashtagList);
	}

	// Les Attachments suivent la visibilité de leur publication
	if (visibility) {
		await db
			.update(attachments)
			.set({ visibility })
			.where(eq(attachments.postId, id));
	}

	const post = await retrieveCleanPost(event, identity, editedPost);

	return {
		status: "ok",
		data: post,
	};
});
