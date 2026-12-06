import { useDb } from "#server/db";
import { referralCodes } from "~~/server/db/schema/referrals";
import { eq } from "drizzle-orm";

import { retrieveCleanReferralCode } from "~~/server/utils/converters/referrals";

import type { H3Event } from "h3";

function normalizeCode(value: unknown): string | null {
	if (typeof value !== "string") return null;

	const code = value.trim().toUpperCase();
	if (!code || !/^[A-Fa-f0-9]{6,10}$/u.test(code)) return null;

	return code;
}

export default defineEventHandler(async (event: H3Event) => {
	const db = useDb(event);

	const code = normalizeCode(event.context.params?.code);

	if (!code) {
		throw createError({
			statusCode: 400,
			statusMessage: "Missing referral code ID",
		});
	}

	const identity = await requireAuth(event);

	const [candidate] = await db
		.select()
		.from(referralCodes)
		.where(eq(referralCodes.code, code));

	if (!candidate) {
		throw createError({
			statusCode: 404,
			statusMessage: "Referral code not found",
		});
	}

	if (candidate.authorId === identity.profileId) {
		await requireAuth(event, { min_level: 6 });
	}

	const [result] = await db
		.update(referralCodes)
		.set({ enabled: false })
		.where(eq(referralCodes.code, code))
		.returning();

	if (!result) {
		throw createError({
			statusCode: 500,
			statusMessage: "Failed to disable referral code",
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
