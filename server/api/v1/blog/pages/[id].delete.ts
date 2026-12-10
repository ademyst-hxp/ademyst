import { useDb } from "#server/db";
import { blogPages } from "#server/db/schema/blog";
import { eq } from "drizzle-orm";

import { normalizeId } from "#server/utils/normalizers/ids";
import { requireAuth } from "#server/utils/middleware/auth";

export default defineEventHandler(async (event) => {
	await requireAuth(event, { min_level: 6 });

	const id = normalizeId(event.context.params?.id);
	if (!id) {
		throw createError({
			statusCode: 400,
			statusMessage: "Invalid page id",
		});
	}

	const db = useDb(event);
	const [page] = await db
		.select({ id: blogPages.id })
		.from(blogPages)
		.where(eq(blogPages.id, id))
		.limit(1);

	if (!page) {
		throw createError({
			statusCode: 404,
			statusMessage: "Page not found",
		});
	}

	await db.delete(blogPages).where(eq(blogPages.id, id));

	return { status: "ok" };
});
