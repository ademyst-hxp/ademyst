import { useDb } from "#server/db";
import { profiles } from "#server/db/schema/profiles";
import { follows } from "#server/db/schema/relations";
import { asc, count, desc, eq, sql } from "drizzle-orm";

import { retrieveSeveralCleanProfiles } from "#server/utils/converters/profiles";
import { requireAuth } from "#server/utils/middleware/auth";

export default defineEventHandler(async (event) => {
	const db = useDb(event);
	const identity = await requireAuth(event);
	const query = getQuery(event);

	const limit = Math.max(1, Math.min(Number(query.limit) || 20, 50));
	const offset = Math.max(Number(query.offset) || 0, 0);

	const followerCounts = db
		.select({
			profileId: follows.followingId,
			count: count().as("count"),
		})
		.from(follows)
		.groupBy(follows.followingId)
		.as("follower_counts");

	const rows = await db
		.select({ profile: profiles })
		.from(profiles)
		.leftJoin(
			followerCounts,
			eq(followerCounts.profileId, profiles.id),
		)
		.orderBy(
			desc(sql`coalesce(${followerCounts.count}, 0)`),
			desc(profiles.createdAt),
			asc(profiles.id),
		)
		.limit(limit)
		.offset(offset);

	const users = await retrieveSeveralCleanProfiles(
		event,
		identity,
		rows.map((row) => row.profile),
		{},
		true,
	);

	return {
		status: "ok",
		users,
		next: offset + limit,
		hasNext: rows.length === limit,
	};
});
