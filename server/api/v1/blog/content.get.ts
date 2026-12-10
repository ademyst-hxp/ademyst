import { useDb } from "#server/db";
import { blogPages, blogSections } from "#server/db/schema/blog";
import { and, asc, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";

import { BLOG_ROOT_SLUGS, BLOG_SLUG_PATTERN } from "~~/shared/consts/blog";
import type { BlogSection } from "~~/shared/models/blog";

export default defineEventHandler(async (event) => {
	const db = useDb(event);
	const pathValue = getQuery(event).path;

	if (typeof pathValue !== "string") {
		throw createError({
			statusCode: 400,
			statusMessage: "Missing blog path",
		});
	}

	const path = pathValue.split("/").filter(Boolean);

	if (
		path.length === 0 ||
		path.some((segment) => !BLOG_SLUG_PATTERN.test(segment))
	) {
		throw createError({
			statusCode: 404,
			statusMessage: "Blog content not found",
		});
	}

	const [root] = await db
		.select()
		.from(blogSections)
		.where(
			and(
				isNull(blogSections.parentId),
				inArray(blogSections.slug, BLOG_ROOT_SLUGS),
				eq(blogSections.slug, path[0]!),
			),
		)
		.limit(1);

	if (!root) {
		throw createError({
			statusCode: 404,
			statusMessage: "Blog content not found",
		});
	}

	const breadcrumbs: BlogSection[] = [root];
	let section = root;

	for (const [index, slug] of path.slice(1).entries()) {
		const [subsection] = await db
			.select()
			.from(blogSections)
			.where(
				and(
					eq(blogSections.parentId, section.id),
					eq(blogSections.slug, slug),
				),
			)
			.limit(1);

		if (subsection) {
			section = subsection;
			breadcrumbs.push(section);
			continue;
		}

		if (index === path.length - 2) {
			const [page] = await db
				.select()
				.from(blogPages)
				.where(
					and(
						eq(blogPages.sectionId, section.id),
						eq(blogPages.slug, slug),
						isNotNull(blogPages.publishedAt),
						eq(blogPages.isIndex, false),
					),
				)
				.limit(1);

			if (page) {
				// Voisins dans l'ordre d'affichage de la section, pour la
				// navigation "précédent / suivant" en bas de page.
				const siblings = await db
					.select({ slug: blogPages.slug, title: blogPages.title })
					.from(blogPages)
					.where(
						and(
							eq(blogPages.sectionId, section.id),
							isNotNull(blogPages.publishedAt),
							eq(blogPages.isIndex, false),
						),
					)
					.orderBy(asc(blogPages.sortOrder), desc(blogPages.publishedAt));
				const position = siblings.findIndex(
					(sibling) => sibling.slug === page.slug,
				);

				return {
					status: "ok",
					type: "page" as const,
					section,
					breadcrumbs,
					page,
					previous: siblings[position - 1] ?? null,
					next: siblings[position + 1] ?? null,
				};
			}
		}

		throw createError({
			statusCode: 404,
			statusMessage: "Blog content not found",
		});
	}

	const [subsections, pages, indexPage] = await Promise.all([
		db
			.select()
			.from(blogSections)
			.where(eq(blogSections.parentId, section.id))
			.orderBy(asc(blogSections.sortOrder), asc(blogSections.title)),

		db
			.select()
			.from(blogPages)
			.where(
				and(
					eq(blogPages.sectionId, section.id),
					isNotNull(blogPages.publishedAt),
					eq(blogPages.isIndex, false),
				),
			)
			.orderBy(asc(blogPages.sortOrder), desc(blogPages.publishedAt)),

		db
			.select()
			.from(blogPages)
			.where(
				and(
					eq(blogPages.sectionId, section.id),
					eq(blogPages.isIndex, true),
					isNotNull(blogPages.publishedAt),
				),
			)
			.limit(1)
			.then((rows) => rows[0] ?? null),
	]);

	return {
		status: "ok",
		type: "section" as const,
		section,
		breadcrumbs,
		subsections,
		pages,
		indexPage,
	};
});
