import { useDb } from "#server/db";
import { blogPages, blogSections } from "#server/db/schema/blog";
import { eq } from "drizzle-orm";

import { normalizeId } from "#server/utils/normalizers/ids";
import { requireAuth } from "#server/utils/middleware/auth";

export default defineEventHandler(async (event) => {
	await requireAuth(event, { min_level: 6 });

	const id = normalizeId(event.context.params?.id);
	if (!id) {
		throw createError({
			statusCode: 400,
			statusMessage: "Invalid section id",
		});
	}

	const db = useDb(event);
	const [section] = await db
		.select()
		.from(blogSections)
		.where(eq(blogSections.id, id))
		.limit(1);

	if (!section) {
		throw createError({
			statusCode: 404,
			statusMessage: "Section not found",
		});
	}

	if (section.parentId === null) {
		throw createError({
			statusCode: 403,
			statusMessage: "Root sections cannot be deleted",
		});
	}

	const [child] = await db
		.select({ id: blogSections.id })
		.from(blogSections)
		.where(eq(blogSections.parentId, id))
		.limit(1);
	const [page] = await db
		.select({ id: blogPages.id })
		.from(blogPages)
		.where(eq(blogPages.sectionId, id))
		.limit(1);

	if (child || page) {
		throw createError({
			statusCode: 409,
			statusMessage: "Move or delete its contents before deleting this section",
		});
	}

	await db.delete(blogSections).where(eq(blogSections.id, id));

	return { status: "ok" };
});
