import { useDb } from "~~/server/db";
import { posts, type Post as DbPost } from "~~/server/db/schema/interactions";
import { follows } from "~~/server/db/schema/relations";
import { asc, desc, eq, and } from "drizzle-orm";

import { retrieveSeveralCleanPosts } from "#server/utils/converters/interactions";
import { normalizeId } from "#server/utils/normalizers/ids";

import type { H3Event } from "h3";

const validChannels = ["all", "following"] as const;

type Channel = (typeof validChannels)[number];

export default defineEventHandler(async (event: H3Event) => {
	const db = useDb(event);

	const identity = await getIdentity(event);
	const postId = normalizeId(event.context.params?.id);

	const query = getQuery(event);

	const limit = Math.min(Number(query.limit) || 100, 100);
	const offset = Math.max(Number(query.offset) || 0, 0);

	if (!postId) {
		throw createError({
			statusCode: 400,
			statusMessage: "Invalid post id",
		});
	}

	const rawChannel = query.channel;

	if (
		rawChannel !== undefined &&
		(typeof rawChannel !== "string" ||
			!validChannels.includes(rawChannel as Channel))
	) {
		throw createError({
			statusCode: 400,
			statusMessage: "Invalid channel",
		});
	}

	const channel: Channel = (rawChannel as Channel | undefined) ?? "all";

	const [post] = await db
		.select()
		.from(posts)
		.where(eq(posts.id, postId))
		.limit(1);

	if (!post) {
		throw createError({
			statusCode: 404,
			statusMessage: "Post not found",
		});
	}

	let candidates: DbPost[] = [];

	switch (channel) {
		case "all":
			candidates = await db
				.select()
				.from(posts)
				.where(eq(posts.parentId, postId))
				// A stable order is required for offset pagination.
				.orderBy(asc(posts.createdAt))
				.limit(limit)
				.offset(offset);
			break;
		case "following":
			if (!identity) {
				throw createError({
					statusCode: 401,
					statusMessage: "Unauthorized",
				});
			}

			candidates = await db
				.select({ posts })
				.from(follows)
				.fullJoin(posts, eq(follows.followingId, posts.profileId))
				.where(
					and(
						eq(follows.followerId, identity.profileId),
						eq(posts.parentId, postId),
					),
				)
				// A stable order is required for offset pagination.
				.orderBy(desc(posts.createdAt))
				.limit(limit)
				.offset(offset)
				.then((results) =>
					results
						.map((result) => result.posts)
						.filter((post): post is DbPost => post !== null),
				);
			break;
	}

	const _posts = await retrieveSeveralCleanPosts(
		event,
		identity,
		candidates,
		true,
	);

	return {
		status: "ok",
		channel,
		post: await retrieveCleanPost(event, identity, post),
		data: _posts,
		next: offset + limit,
		hasNext: candidates.length === limit,
	};
});
