import { useDb } from "#server/db";
import { blogPages, blogSections } from "#server/db/schema/blog";
import { asc, desc, getTableColumns } from "drizzle-orm";

import { requireAuth } from "#server/utils/middleware/auth";

export default defineEventHandler(async (event) => {
	await requireAuth(event, { min_level: 6 });

	const db = useDb(event);

	// Le contenu des pages peut être volumineux : l'éditeur ne le charge que
	// pour la page ouverte (GET /blog/pages/:id).
	const { content: _content, ...pageColumns } = getTableColumns(blogPages);

	const [sections, pages] = await Promise.all([
		db
			.select()
			.from(blogSections)
			.orderBy(asc(blogSections.sortOrder), asc(blogSections.title)),
		db
			.select(pageColumns)
			.from(blogPages)
			.orderBy(asc(blogPages.sortOrder), desc(blogPages.updatedAt)),
	]);

	return {
		status: "ok",
		sections,
		pages,
	};
});
