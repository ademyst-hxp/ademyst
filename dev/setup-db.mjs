import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import postgres from "postgres";

const databaseUrl = process.env.DIRECT_URL;

if (!databaseUrl) {
	throw new Error("DIRECT_URL is not defined");
}

const client = postgres(databaseUrl, { max: 1 });

try {
	await client`CREATE EXTENSION IF NOT EXISTS pg_trgm`;

	const [{ type_exists: notificationTypeExists }] = await client`
		SELECT EXISTS (
			SELECT 1
			FROM pg_type AS t
			INNER JOIN pg_namespace AS n ON n.oid = t.typnamespace
			WHERE t.typname = 'notification_type'
				AND n.nspname = 'public'
		) AS type_exists
	`;

	if (notificationTypeExists) {
		await client`ALTER TYPE "public"."notification_type" ADD VALUE IF NOT EXISTS 'interaction.quote'`;
	}

	const [
		{
			notification_type_is_text: notificationTypeIsText,
			posts_need_curated: postsNeedCurated,
		},
	] = await client`
		SELECT
			EXISTS (
				SELECT 1
				FROM information_schema.columns
				WHERE table_schema = 'public'
					AND table_name = 'notifications'
					AND column_name = 'type'
					AND data_type = 'text'
			) AS notification_type_is_text,
			EXISTS (
				SELECT 1
				FROM information_schema.tables
				WHERE table_schema = 'public'
					AND table_name = 'posts'
			)
			AND NOT EXISTS (
				SELECT 1
				FROM information_schema.columns
				WHERE table_schema = 'public'
					AND table_name = 'posts'
					AND column_name = 'curated'
			) AS posts_need_curated
	`;

	if (
		(notificationTypeIsText && notificationTypeExists) ||
		postsNeedCurated
	) {
		await client.begin(async (transaction) => {
			if (notificationTypeIsText && notificationTypeExists) {
				// Recreate legacy checks after conversion so they compare text casts, not enum to text.
				const constraintNames = [
					"notifications_subject_refs",
					"notifications_actor_ref",
					"notifications_report_refs",
					"notifications_announcement_ref",
					"notifications_entitlement_refs",
				];

				for (const name of constraintNames) {
					await transaction`ALTER TABLE "public"."notifications" DROP CONSTRAINT IF EXISTS ${transaction(name)}`;
				}

				await transaction`
					ALTER TABLE "public"."notifications"
					ALTER COLUMN "type" TYPE "public"."notification_type"
					USING "type"::text::"public"."notification_type"
				`;

				await transaction`
					ALTER TABLE "public"."notifications"
					ADD CONSTRAINT "notifications_subject_refs"
					CHECK (CASE
						WHEN "type"::text IN ('content.post', 'interaction.reply', 'interaction.quote')
							THEN "post_id" IS NOT NULL AND "whisper_id" IS NULL
						WHEN "type"::text = 'content.whisper'
							THEN "whisper_id" IS NOT NULL AND "post_id" IS NULL
						WHEN "type"::text IN ('interaction.reaction', 'interaction.milestone')
							THEN num_nonnulls("post_id", "whisper_id") = 1
						ELSE "post_id" IS NULL AND "whisper_id" IS NULL
					END)
				`;
				await transaction`
					ALTER TABLE "public"."notifications"
					ADD CONSTRAINT "notifications_actor_ref"
					CHECK (CASE
						WHEN "type"::text IN (
							'content.post', 'content.whisper',
							'interaction.reaction', 'interaction.reply', 'interaction.quote',
							'relation.follower', 'relation.request'
						) THEN "actor_id" IS NOT NULL
						ELSE "actor_id" IS NULL
					END)
				`;
				await transaction`
					ALTER TABLE "public"."notifications"
					ADD CONSTRAINT "notifications_report_refs"
					CHECK (num_nonnulls("profile_report_id", "post_report_id", "whisper_report_id")
						= CASE WHEN "type"::text LIKE 'report.%' THEN 1 ELSE 0 END)
				`;
				await transaction`
					ALTER TABLE "public"."notifications"
					ADD CONSTRAINT "notifications_announcement_ref"
					CHECK (("type"::text LIKE 'announcement.%') = ("announcement_id" IS NOT NULL))
				`;
				await transaction`
					ALTER TABLE "public"."notifications"
					ADD CONSTRAINT "notifications_entitlement_refs"
					CHECK (("sanction_id" IS NULL OR "type"::text LIKE 'sanction.%')
						AND ("badge_entitlement_id" IS NULL OR "type"::text LIKE 'badge.%')
						AND ("level_entitlement_id" IS NULL OR "type"::text LIKE 'level.%'))
				`;
			}

			if (postsNeedCurated) {
				// Existing roots stay visible by default; replies start uncurated.
				await transaction`
					ALTER TABLE "public"."posts"
					ADD COLUMN "curated" boolean DEFAULT true NOT NULL
				`;
				await transaction`
					UPDATE "public"."posts"
					SET "curated" = ("parent_id" IS NULL)
				`;
			}
		});
	}
} finally {
	await client.end();
}

const result = spawnSync(
	process.execPath,
	[resolve("node_modules/drizzle-kit/bin.cjs"), "push", "--force"],
	{ stdio: "inherit", env: process.env },
);

if (result.error) {
	throw result.error;
}

if (result.status !== 0) {
	process.exitCode = result.status ?? 1;
}
