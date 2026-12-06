import { useDb } from "#server/db";
import { blogPages, blogSections } from "#server/db/schema/blog";
import { and, eq, ne } from "drizzle-orm";

import { isReservedBlogSlug, normalizeBlogContent, normalizeBlogDescription, normalizeBlogSlug, normalizeBlogSortOrder, normalizeBlogTitle } from "#server/utils/blog";
import { normalizeId } from "#server/utils/normalizers/ids";
import { requireAuth } from "#server/utils/middleware/auth";

export default defineEventHandler(async (event) => {
	const identity = await requireAuth(event, { min_level: 6 });
	const db = useDb(event);
	const id = normalizeId(event.context.params?.id);

	if (!id) {
		throw createError({
			statusCode: 400,
			statusMessage: "Invalid page id",
		});
	}

	const [current] = await db
		.select()
		.from(blogPages)
		.where(eq(blogPages.id, id))
		.limit(1);

	if (!current) {
		throw createError({
			statusCode: 404,
			statusMessage: "Page not found",
		});
	}

	const body = await readBody(event);
	if (!body || typeof body !== "object") {
		throw createError({ statusCode: 400, statusMessage: "Missing payload" });
	}

	const sectionId = normalizeId(body.sectionId ?? current.sectionId);
	if (!sectionId) {
		throw createError({
			statusCode: 400,
			statusMessage: "Invalid section id",
		});
	}

	const [section] = await db
		.select({ id: blogSections.id })
		.from(blogSections)
		.where(eq(blogSections.id, sectionId))
		.limit(1);

	if (!section) {
		throw createError({
			statusCode: 404,
			statusMessage: "Section not found",
		});
	}

	const slug = normalizeBlogSlug(body.slug ?? current.slug);
	const title = normalizeBlogTitle(body.title ?? current.title);
	const summary = normalizeBlogDescription(body.summary ?? current.summary);
	const content = normalizeBlogContent(body.content ?? current.content);
	const sortOrder = normalizeBlogSortOrder(body.sortOrder ?? current.sortOrder);
	const published =
		body.published === undefined
			? current.publishedAt !== null
			: body.published;
	const isIndex =
		body.isIndex === undefined ? current.isIndex : body.isIndex;

	if (typeof published !== "boolean") {
		throw createError({
			statusCode: 400,
			statusMessage: "Invalid published value",
		});
	}

	if (typeof isIndex !== "boolean") {
		throw createError({
			statusCode: 400,
			statusMessage: "Invalid index value",
		});
	}

	if (published && !content.trim()) {
		throw createError({
			statusCode: 400,
			statusMessage: "Published pages require content",
		});
	}

	if (isIndex) {
		const [existingIndex] = await db
			.select({ id: blogPages.id })
			.from(blogPages)
			.where(
				and(
					eq(blogPages.sectionId, sectionId),
					eq(blogPages.isIndex, true),
					ne(blogPages.id, id),
				),
			)
			.limit(1);

		if (existingIndex) {
			throw createError({
				statusCode: 409,
				statusMessage: "This section already has an index page",
			});
		}
	}

	const [duplicatePage] = await db
		.select({ id: blogPages.id })
		.from(blogPages)
		.where(
			and(
				eq(blogPages.sectionId, sectionId),
				eq(blogPages.slug, slug),
			),
		)
		.limit(1);
	const [duplicateSection] = await db
		.select({ id: blogSections.id })
		.from(blogSections)
		.where(
			and(
				eq(blogSections.parentId, sectionId),
				eq(blogSections.slug, slug),
			),
		)
		.limit(1);

	if (
		(duplicatePage && duplicatePage.id !== id) ||
		duplicateSection ||
		(await isReservedBlogSlug(db, sectionId, slug))
	) {
		throw createError({
			statusCode: 409,
			statusMessage: "This slug is already in use in the section",
		});
	}

	const [page] = await db
		.update(blogPages)
		.set({
			sectionId,
			slug,
			title,
			summary,
			content,
			sortOrder,
			isIndex,
			publishedAt: published
				? (current.publishedAt ?? new Date())
				: null,
			updatedBy: identity.profileId,
			updatedAt: new Date(),
		})
		.where(eq(blogPages.id, id))
		.returning();

	if (!page) {
		throw createError({
			statusCode: 500,
			statusMessage: "Failed to update page",
		});
	}

	return { status: "ok", page };
});
