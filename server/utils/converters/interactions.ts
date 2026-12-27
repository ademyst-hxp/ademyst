import { useDb } from "#server/db";
import { attachments } from "~~/server/db/schema/drive";
import {
	postReactions,
	postVisits,
	posts,
	postsFlags,
	postsHashtags,
	hashtags,
} from "~~/server/db/schema/interactions";
import { type Post as DbPost } from "~~/server/db/schema/interactions";
import {
	type PostFlag as DbPostFlag,
	type Hashtag as DbHashtag,
	type PostHashtag as DbPostHashtag,
	type PostReaction as DbPostReaction,
} from "~~/server/db/schema/interactions";
import { type Whisper as DbWhisper } from "~~/server/db/schema/interactions";
import { type WhisperReaction as DbWhisperReaction } from "~~/server/db/schema/interactions";
import { profiles } from "~~/server/db/schema/profiles";
import { postReports } from "~~/server/db/schema/reports";
import { and, count, eq, inArray, or } from "drizzle-orm";

import { convertSeveralAttachments } from "~~/server/utils/converters/drive";
import {
	retrieveCleanProfile,
	retrieveSeveralCleanProfiles,
} from "~~/server/utils/converters/profiles";
import {
	canAccessEntity,
	getPrivacySettings,
	getRelationshipStatus,
	getSeveralPrivacySettings,
	getSeveralRelationshipStatus,
} from "~~/server/utils/helpers/privacy";
import { calculateRatingScore } from "~~/shared/utils/interactions";

import type { Post } from "~~/shared/models/interactions";
import type {
	PostFlag,
	PostReactionType,
	Hashtag,
} from "~~/shared/models/interactions";
import type { PostReaction } from "~~/shared/models/interactions";
import type { Whisper } from "~~/shared/models/interactions";
import type { WhisperReaction } from "~~/shared/models/interactions";
import type { Profile } from "~~/shared/models/profiles";
import type { H3Event } from "h3";

function groupBy<T, K>(items: T[], key: (item: T) => K): Map<K, T[]> {
	const map = new Map<K, T[]>();

	for (const item of items) {
		const k = key(item);
		const arr = map.get(k);

		if (arr) {
			arr.push(item);
		} else {
			map.set(k, [item]);
		}
	}

	return map;
}

export async function retrieveCleanPost(
	event: H3Event,
	identity: Identity | null | undefined,
	post: DbPost,
): Promise<Post> {
	const db = useDb(event);

	const author = await db.query.profiles.findFirst({
		where: (profile, { eq }) => eq(profile.id, post.profileId),
	});

	if (!author) {
		throw new Error("Author not found");
	}

	const profile = await retrieveCleanProfile(event, identity, author);

	const relationships = await getRelationshipStatus(event, identity, author);

	const privacy = await getPrivacySettings(event, author);

	const access = await canAccessEntity(
		privacy,
		relationships,
		post.visibility,
	);

	const [
		files,
		reactionCounts,
		visits,
		myLikes,
		myVisits,
		myQuotes,
		flags,
		tagsAssociations,
		answers,
		quotes,
		reports,
	] = await Promise.all([
		access
			? db
					.select()
					.from(attachments)
					.where(eq(attachments.postId, post.id))
					.orderBy(attachments.createdAt)
			: Promise.resolve([]),

		db
			.select({
				reaction: postReactions.reaction,
				count: count(),
			})
			.from(postReactions)
			.where(eq(postReactions.postId, post.id))
			.groupBy(postReactions.reaction),

		db
			.select({
				count: count(),
			})
			.from(postVisits)
			.where(eq(postVisits.postId, post.id))
			.groupBy(postVisits.timesVisited)
			.then(([row]) => row?.count ?? 0),

		identity
			? db
					.select({ id: postReactions.id })
					.from(postReactions)
					.where(
						and(
							eq(postReactions.postId, post.id),
							eq(postReactions.profileId, identity.profileId),
							eq(postReactions.reaction, "like"),
						),
					)
					.limit(1)
			: Promise.resolve([]),

		identity
			? db
					.select({ id: postVisits.id })
					.from(postVisits)
					.where(
						and(
							eq(postVisits.postId, post.id),
							eq(postVisits.profileId, identity.profileId),
						),
					)
					.limit(1)
			: Promise.resolve([]),

		identity
			? db
					.select({ id: posts.id })
					.from(posts)
					.where(
						and(
							eq(posts.quoteId, post.id),
							eq(posts.profileId, identity.profileId),
						),
					)
					.limit(1)
			: Promise.resolve([]),

		db.select().from(postsFlags).where(eq(postsFlags.postId, post.id)),

		db
			.select()
			.from(postsHashtags)
			.where(eq(postsHashtags.postId, post.id))
			.fullJoin(hashtags, eq(postsHashtags.hashtag, hashtags.tag)),

		db
			.select({
				count: count(),
			})
			.from(posts)
			.where(eq(posts.parentId, post.id))
			.then(([row]) => row?.count ?? 0),

		db
			.select({
				count: count(),
			})
			.from(posts)
			.where(eq(posts.quoteId, post.id))
			.then(([row]) => row?.count ?? 0),

		db
			.select()
			.from(postReports)
			.where(
				and(
					eq(postReports.reportedPostId, post.id),
					or(
						identity
							? eq(postReports.reporterId, identity.accountId)
							: undefined,
						eq(postReports.status, "pending"),
					),
				),
			),
	]);

	const shouldTruncate = !access;

	const computedReactions = reactionCounts.reduce(
		(acc, row) => {
			acc[row.reaction] = row.count;

			return acc;
		},
		{} as Record<PostReactionType, number>,
	);

	const pendingReports = reports.filter(
		(report) => report.status === "pending",
	);

	const myReports = reports.filter(
		(report) => report.reporterId === identity?.accountId,
	);

	const validTagAssociations = tagsAssociations.filter(
		(
			row,
		): row is (typeof tagsAssociations)[number] & {
			post_hashtags: NonNullable<(typeof row)["post_hashtags"]>;
		} => row.post_hashtags !== null,
	);

	const tags = validTagAssociations
		.map((row) => row.hashtags)
		.filter((tag): tag is NonNullable<typeof tag> => !!tag);

	return {
		id: post.id,
		profile,
		parentId: post.parentId,
		quoteId: post.quoteId,
		rootId: post.rootId,
		depth: post.depth,
		content: shouldTruncate ? "" : post.content,
		visibility: post.visibility,
		curated: post.curated,
		createdAt: post.createdAt,
		updatedAt: post.updatedAt,
		attachments: shouldTruncate ? [] : convertSeveralAttachments(files),

		tags: await retrieveSeveralCleanHashtags(event, identity, tags),

		flags: {
			...flags.reduce(
				(acc, flag) => {
					acc[flag.type] = true;
					return acc;
				},
				{} as Record<PostFlag["type"], boolean>,
			),

			reported: pendingReports.length > 3,
		},

		stats: {
			reactions: computedReactions,
			quotes,
			answers,
			visits,
			score: calculateRatingScore(
				post.createdAt,
				shouldTruncate ? "" : post.content,
				profile.level ?? 0,
				{
					reactions: computedReactions,
					answers,
				},
				{
					...flags.reduce(
						(acc, flag) => {
							acc[flag.type] = true;
							return acc;
						},
						{} as Record<PostFlag["type"], boolean>,
					),

					reported: pendingReports.length > 3,
				},
				files.filter((file) => file.type === "link").length,
			),
		},

		interaction: {
			liked: myLikes.length > 0,
			visited: myVisits.length > 0,
			quoted: myQuotes.length > 0,
			reported: myReports.length > 0,
			saved: false,
		},
	};
}

export async function retrieveSeveralCleanPosts(
	event: H3Event,
	identity: Identity | null | undefined,
	dbPosts: DbPost[],
	giveUpIfNoAccess = false,
): Promise<Post[]> {
	const db = useDb(event);

	if (dbPosts.length === 0) {
		return [];
	}

	const postIds = [...new Set(dbPosts.map((post) => post.id))];

	const authorIds = [...new Set(dbPosts.map((post) => post.profileId))];

	/*
	 * Tout ce qui concerne les auteurs est batché.
	 */
	const dbAuthors = await db
		.select()
		.from(profiles)
		.where(inArray(profiles.id, authorIds));

	const [allRelationships, allPrivacy] = await Promise.all([
		getSeveralRelationshipStatus(event, identity, dbAuthors),

		getSeveralPrivacySettings(event, dbAuthors),
	]);

	const [
		authorsList,
		allAttachments,
		reactionCounts,
		visits,
		myLikes,
		myVisits,
		myQuotes,
		allFlags,
		allTagAssociations,
		answerCounts,
		quoteCounts,
		allReports,
	] = await Promise.all([
		retrieveSeveralCleanProfiles(event, identity, dbAuthors, {
			relationships: allRelationships,
			privacy: allPrivacy,
		}),

		db
			.select()
			.from(attachments)
			.where(inArray(attachments.postId, postIds))
			.orderBy(attachments.createdAt),

		db
			.select({
				postId: postReactions.postId,
				reaction: postReactions.reaction,
				count: count(),
			})
			.from(postReactions)
			.where(inArray(postReactions.postId, postIds))
			.groupBy(postReactions.postId, postReactions.reaction),

		db
			.select({
				postId: postVisits.postId,
				count: count(),
			})
			.from(postVisits)
			.where(inArray(postVisits.postId, postIds))
			.groupBy(postVisits.postId),

		identity
			? db
					.select({ postId: postReactions.postId })
					.from(postReactions)
					.where(
						and(
							inArray(postReactions.postId, postIds),
							eq(postReactions.profileId, identity.profileId),
							eq(postReactions.reaction, "like"),
						),
					)
			: Promise.resolve([]),

		identity
			? db
					.select({ postId: postVisits.postId })
					.from(postVisits)
					.where(
						and(
							inArray(postVisits.postId, postIds),
							eq(postVisits.profileId, identity.profileId),
						),
					)
			: Promise.resolve([]),

		identity
			? db
					.select({ postId: posts.quoteId })
					.from(posts)
					.where(
						and(
							inArray(posts.quoteId, postIds),
							eq(posts.profileId, identity.profileId),
						),
					)
			: Promise.resolve([]),

		db.select().from(postsFlags).where(inArray(postsFlags.postId, postIds)),

		await db
			.select()
			.from(postsHashtags)
			.where(inArray(postsHashtags.postId, postIds))
			.fullJoin(hashtags, eq(postsHashtags.hashtag, hashtags.tag)),

		db
			.select({
				parentId: posts.parentId,
				count: count(),
			})
			.from(posts)
			.where(inArray(posts.parentId, postIds))
			.groupBy(posts.parentId),

		db
			.select({
				quoteId: posts.quoteId,
				count: count(),
			})
			.from(posts)
			.where(inArray(posts.quoteId, postIds))
			.groupBy(posts.quoteId),

		db
			.select()
			.from(postReports)
			.where(
				and(
					inArray(postReports.reportedPostId, postIds),
					or(
						identity
							? eq(postReports.reporterId, identity.accountId)
							: undefined,
						eq(postReports.status, "pending"),
					),
				),
			),
	]);

	const authors = new Map<string, Profile>(
		authorsList.map((author) => [author.id, author]),
	);

	const attachmentsMap = groupBy(
		allAttachments,
		(attachment) => attachment.postId,
	);

	const reactionsMap = groupBy(reactionCounts, (row) => row.postId);

	const visitsMap = new Map(visits.map((row) => [row.postId, row.count]));

	const likedPostIds = new Set(myLikes.map((like) => like.postId));
	const visitedPostIds = new Set(myVisits.map((visit) => visit.postId));
	const quotedPostIds = new Set(myQuotes.map((quote) => quote.postId));

	const flagsMap = groupBy(allFlags, (flag) => flag.postId);

	const reportsMap = groupBy(allReports, (report) => report.reportedPostId);

	const answersMap = new Map(
		answerCounts.map((row) => [row.parentId!, row.count]),
	);

	const quotesMap = new Map(
		quoteCounts.map((row) => [row.quoteId!, row.count]),
	);

	const validTagAssociations = allTagAssociations.filter(
		(
			row,
		): row is (typeof allTagAssociations)[number] & {
			post_hashtags: NonNullable<(typeof row)["post_hashtags"]>;
			hashtags: NonNullable<(typeof row)["hashtags"]>;
		} => row.post_hashtags !== null && row.hashtags !== null,
	);

	const hashtagsMap = groupBy(
		validTagAssociations,
		(row) => row.post_hashtags.postId,
	);

	const result: (Post | null)[] = await Promise.all(
		dbPosts.map(async (post) => {
			const author = authors.get(post.profileId);

			if (!author) {
				throw new Error("Author not found");
			}

			const relationship = allRelationships[author.id]!;

			const privacy = allPrivacy[author.id]!;

			const access = canAccessEntity(
				privacy,
				relationship,
				post.visibility,
			);

			if (!access && giveUpIfNoAccess) {
				return null;
			}

			const reactions = reactionsMap.get(post.id) ?? [];

			const flags = flagsMap.get(post.id) ?? [];

			const files = access ? (attachmentsMap.get(post.id) ?? []) : [];

			const computedReactions = reactions.reduce(
				(acc, row) => {
					acc[row.reaction] = row.count;

					return acc;
				},
				{} as Record<PostReactionType, number>,
			);

			const computedFlags = flags.reduce(
				(acc, flag) => {
					acc[flag.type] = true;

					return acc;
				},
				{} as Record<PostFlag["type"], boolean>,
			);

			const reports = reportsMap.get(post.id) ?? [];

			const pendingReports = reports.filter(
				(report) => report.status === "pending",
			);

			const myReports = reports.filter(
				(report) => report.reporterId === identity?.accountId,
			);

			const answers = answersMap.get(post.id) ?? 0;
			const visitsCount = visitsMap.get(post.id) ?? 0;
			const quotesCount = quotesMap.get(post.id) ?? 0;

			return {
				id: post.id,
				profile: author,
				parentId: post.parentId,
				quoteId: post.quoteId,
				rootId: post.rootId,
				depth: post.depth,
				content: access ? post.content : "",
				visibility: post.visibility,
				curated: post.curated,
				createdAt: post.createdAt,
				updatedAt: post.updatedAt,

				attachments: convertSeveralAttachments(files),
				tags: await retrieveSeveralCleanHashtags(
					event,
					identity,
					(hashtagsMap.get(post.id) ?? []).map((row) => row.hashtags),
				),

				flags: {
					...computedFlags,
					reported: pendingReports.length > 3,
				},

				stats: {
					reactions: computedReactions,
					answers,
					quotes: quotesCount,
					visits: visitsCount,
					score: calculateRatingScore(
						post.createdAt,
						access ? post.content : "",
						author.level ?? 0,
						{
							reactions: computedReactions,
							answers,
						},
						computedFlags,
						files.filter((file) => file.type === "link").length,
					),
				},

				interaction: {
					liked: likedPostIds.has(post.id),
					visited: visitedPostIds.has(post.id),
					quoted: quotedPostIds.has(post.id),
					reported: myReports.length > 0,
					saved: false,
				},
			};
		}),
	);

	return result.filter((item): item is NonNullable<typeof item> => !!item);
}

export function convertPostReaction(reaction: DbPostReaction): PostReaction {
	return reaction;
}

export function convertPostFlag(flag: DbPostFlag): PostFlag {
	return flag;
}

/************************************************/

export async function retrieveCleanHashtag(
	event: H3Event,
	identity: Identity | null | undefined,
	hashtag: DbHashtag,
): Promise<Hashtag> {
	return {
		tag: hashtag.tag,
		flags: {
			NFE: hashtag.NFE,
			irrelevant: hashtag.irrelevant,
			suicide: hashtag.suicide,
		},
		createdAt: hashtag.createdAt,
		updatedAt: hashtag.updatedAt,
	};
}

export function retrieveSeveralCleanHashtags(
	event: H3Event,
	identity: Identity | null | undefined,
	hashtags: DbHashtag[],
): Promise<Hashtag[]> {
	return Promise.all(
		hashtags.map((hashtag) => ({
			tag: hashtag.tag,
			flags: {
				NFE: hashtag.NFE,
				irrelevant: hashtag.irrelevant,
				suicide: hashtag.suicide,
			},
			createdAt: hashtag.createdAt,
			updatedAt: hashtag.updatedAt,
		})),
	);
}

/************************************************/

export async function retrieveCleanWhisper(
	event: H3Event,
	identity: Identity | null | undefined,
	whisper: DbWhisper,
): Promise<Whisper> {
	const db = useDb(event);
	const storage = useDrive(event, "files");

	const author = await db.query.profiles.findFirst({
		where: (profile, { eq }) => eq(profile.id, whisper.profileId),
	});

	if (!author) {
		throw new Error("Author not found");
	}

	const profile = await retrieveCleanProfile(event, identity, author);

	const relationships = await getRelationshipStatus(event, identity, author);

	const privacy = await getPrivacySettings(event, author);

	const access = canAccessEntity(privacy, relationships, whisper.visibility);

	const shouldTruncate = !access;

	const backgroundKey = `/whispers/${whisper.id}.webp`;
	const exists = await storage.exists(backgroundKey);

	const image =
		exists && !shouldTruncate
			? await storage.signedUrl(backgroundKey)
			: null;

	return {
		id: whisper.id,
		profile,
		content: shouldTruncate ? "" : whisper.content,

		image,

		color: whisper.color,
		textColor: whisper.textColor,
		visibility: whisper.visibility,
		createdAt: whisper.createdAt,
	};
}

export async function retrieveSeveralCleanWhispers(
	event: H3Event,
	identity: Identity | null | undefined,
	dbWhispers: DbWhisper[],
	giveUpIfNoAccess = false,
): Promise<Whisper[]> {
	const db = useDb(event);
	const storage = useDrive(event, "files");

	if (dbWhispers.length === 0) {
		return [];
	}

	const authorIds = [
		...new Set(dbWhispers.map((whisper) => whisper.profileId)),
	];

	const dbAuthors = await db
		.select()
		.from(profiles)
		.where(inArray(profiles.id, authorIds));

	const [allRelationships, allPrivacy] = await Promise.all([
		getSeveralRelationshipStatus(event, identity, dbAuthors),

		getSeveralPrivacySettings(event, dbAuthors),
	]);

	const authorsList = await retrieveSeveralCleanProfiles(
		event,
		identity,
		dbAuthors,
		{
			relationships: allRelationships,
			privacy: allPrivacy,
		},
	);

	const authors = new Map(authorsList.map((author) => [author.id, author]));

	const images = new Map(
		(await Promise.all(
			dbWhispers.map(async (whisper) => {
				const exists = await storage.exists(
					`/whispers/${whisper.id}.webp`,
				);

				if (exists) {
					return [
						whisper.id,
						await storage.signedUrl(`/whispers/${whisper.id}.webp`),
					];
				}

				return [whisper.id, null];
			}),
		)) as [string, string | null][],
	);

	const result: (Whisper | null)[] = dbWhispers.map((whisper) => {
		const author = authors.get(whisper.profileId);

		if (!author) {
			throw new Error("Author not found");
		}

		const relationship = allRelationships[author.id]!;

		const privacy = allPrivacy[author.id]!;

		const access = canAccessEntity(
			privacy,
			relationship,
			whisper.visibility,
		);

		if (!access && giveUpIfNoAccess) {
			return null;
		}

		const shouldTruncate = !access;

		const image = shouldTruncate ? null : (images.get(whisper.id) ?? null);

		return {
			id: whisper.id,
			profile: author,

			content: shouldTruncate ? "" : whisper.content,

			image,

			color: whisper.color,
			textColor: whisper.textColor,
			visibility: whisper.visibility,
			createdAt: whisper.createdAt,
		};
	});

	return result.filter((item): item is NonNullable<typeof item> => !!item);
}

export function convertWhisperReaction(
	reaction: DbWhisperReaction,
): WhisperReaction {
	return {
		id: reaction.id,
		whisperId: reaction.whisperId,
		profileId: reaction.profileId,
		reaction: reaction.reaction,
		createdAt: reaction.createdAt,
	};
}
