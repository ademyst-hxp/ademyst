import { sql } from "drizzle-orm";

import { notifications } from "#server/db/schema/inbox";

import type { NotificationType } from "~~/shared/models/inbox";

export function notificationTypeIs(value: NotificationType) {
	return sql`${notifications.type}::text = ${value}`;
}

export function notificationTypeIn(values: readonly NotificationType[]) {
	if (values.length === 0) return sql`false`;

	return sql`${notifications.type}::text in (${sql.join(
		values.map((value) => sql`${value}`),
		sql`, `,
	)})`;
}
