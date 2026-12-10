import { useDb } from "#server/db";
import { blogPages, blogSections } from "#server/db/schema/blog";
import { and, eq } from "drizzle-orm";

import { generateHexId } from "#server/utils/ids";
import { normalizeId } from "#server/utils/normalizers/ids";
import {
	isReservedBlogSlug,
	normalizeBlogDescription,
	normalizeBlogSlug,
	normalizeBlogSortOrder,
	normalizeBlogTitle,
} from "#server/utils/blog";
import { requireAuth } from "#server/utils/middleware/auth";

export default defineEventHandler(async (event) => {
	const identity = await requireAuth(event, { min_level: 6 });
	const db = useDb(event);
	const body = await readBody(event);

	if (!body || typeof body !== "object") {
		throw createError({ statusCode: 400, statusMessage: "Missing payload" });
	}

	const parentId = normalizeId(body.parentId);
	if (!parentId) {
		throw createError({
			statusCode: 400,
			statusMessage: "A parent section is required",
		});
	}

	const [parent] = await db
		.select()
		.from(blogSections)
		.where(eq(blogSections.id, parentId))
		.limit(1);

	if (!parent) {
		throw createError({
			statusCode: 404,
			statusMessage: "Parent section not found",
		});
	}

	const slug = normalizeBlogSlug(body.slug);
	const title = normalizeBlogTitle(body.title);
	const description = normalizeBlogDescription(body.description);
	const sortOrder = normalizeBlogSortOrder(body.sortOrder);

	const [existingSection] = await db
		.select({ id: blogSections.id })
		.from(blogSections)
		.where(eq(blogSections.slug, slug))
		.limit(1);

	const [existingPage] = await db
		.select({ id: blogPages.id })
		.from(blogPages)
		.where(and(eq(blogPages.sectionId, parentId), eq(blogPages.slug, slug)))
		.limit(1);

	if (
		existingSection ||
		existingPage ||
		(await isReservedBlogSlug(db, parentId, slug))
	) {
		throw createError({
			statusCode: 409,
			statusMessage: "This slug is already in use",
		});
	}

	const [section] = await db
		.insert(blogSections)
		.values({
			id: generateHexId(),
			parentId,
			slug,
			title,
			description,
			sortOrder,
			createdBy: identity.profileId,
			updatedBy: identity.profileId,
		})
		.returning();

	if (!section) {
		throw createError({
			statusCode: 500,
			statusMessage: "Failed to create section",
		});
	}

	return { status: "ok", section };
});
