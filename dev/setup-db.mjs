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
