import { useDb } from "#server/db";
import { blogPages, blogSections } from "#server/db/schema/blog";
import { and, eq } from "drizzle-orm";

import { generateHexId } from "#server/utils/ids";
import { isReservedBlogSlug, normalizeBlogContent, normalizeBlogDescription, normalizeBlogSlug, normalizeBlogSortOrder, normalizeBlogTitle } from "#server/utils/blog";
import { normalizeId } from "#server/utils/normalizers/ids";
import { requireAuth } from "#server/utils/middleware/auth";

export default defineEventHandler(async (event) => {
	const identity = await requireAuth(event, { min_level: 6 });
	const db = useDb(event);
	const body = await readBody(event);

	if (!body || typeof body !== "object") {
		throw createError({ statusCode: 400, statusMessage: "Missing payload" });
	}

	const sectionId = normalizeId(body.sectionId);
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

	const slug = normalizeBlogSlug(body.slug);
	const title = normalizeBlogTitle(body.title);
	const summary = normalizeBlogDescription(body.summary);
	const content = normalizeBlogContent(body.content);
	const sortOrder = normalizeBlogSortOrder(body.sortOrder);
	const published = body.published === true;
	const isIndex = body.isIndex === undefined ? false : body.isIndex;

	if (body.published !== undefined && typeof body.published !== "boolean") {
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
		duplicatePage ||
		duplicateSection ||
		(await isReservedBlogSlug(db, sectionId, slug))
	) {
		throw createError({
			statusCode: 409,
			statusMessage: "This slug is already in use in the section",
		});
	}

	const now = new Date();
	const [page] = await db
		.insert(blogPages)
		.values({
			id: generateHexId(),
			sectionId,
			slug,
			title,
			summary,
			content,
			sortOrder,
			publishedAt: published ? now : null,
			isIndex,
			createdBy: identity.profileId,
			updatedBy: identity.profileId,
		})
		.returning();

	if (!page) {
		throw createError({
			statusCode: 500,
			statusMessage: "Failed to create page",
		});
	}

	return { status: "ok", page };
});
