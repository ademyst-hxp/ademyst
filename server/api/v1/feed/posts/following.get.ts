import { useDb } from "#server/db";
import { posts } from "#server/db/schema/interactions";
import { follows } from "#server/db/schema/relations";
import { and, eq } from "drizzle-orm/sql/expressions/conditions";
import { desc } from "drizzle-orm/sql/expressions/select";

import { retrieveSeveralCleanPosts } from "#server/utils/converters/interactions";
import { requireAuth } from "#server/utils/middleware/auth";

export default defineEventHandler(async (event) => {
	const db = useDb(event);

	const identity = await requireAuth(event);

	const query = getQuery(event);

	const limit = Math.min(Number(query.limit) || 100, 100);
	const offset = Math.max(Number(query.offset) || 0, 0);

	const rawPosts = await db
		.select()
		.from(follows)
		.innerJoin(posts, eq(follows.followingId, posts.profileId))
		.where(
			and(
				eq(follows.followerId, identity.profileId),
				eq(posts.curated, true),
			),
		)
		.orderBy(desc(posts.createdAt))
		.limit(limit)
		.offset(offset);

	const resolvedPosts = await retrieveSeveralCleanPosts(
		event,
		identity,
		rawPosts.map((row) => row.posts),
		true,
	);

	const filteredPosts = resolvedPosts.filter(
		(post): post is NonNullable<typeof post> => post !== null,
	);

	return {
		status: "ok",
		posts: filteredPosts,
		next: offset + limit,
		hasNext: rawPosts.length === limit,
	};
});
