import { useDb } from "#server/db";
import { referralCodes } from "~~/server/db/schema/referrals";

import { retrieveCleanReferralCode } from "~~/server/utils/converters/referrals";

import type { H3Event } from "h3";

export default defineEventHandler(async (event: H3Event) => {
	const db = useDb(event);

	const identity = await requireAuth(event);

	const code = generateHexId().toUpperCase();

	const [result] = await db
		.insert(referralCodes)
		.values({
			authorId: identity.profileId,
			code,
		})
		.returning();

	if (!result) {
		throw createError({
			statusCode: 500,
			statusMessage: "Failed to create referral code",
		});
	}

	const cleanReferral = await retrieveCleanReferralCode(
		event,
		identity,
		result,
	);

	return {
		status: "ok",
		data: cleanReferral,
	};
});
