import { useDb } from "#server/db";
import { blogPages, blogSections } from "#server/db/schema/blog";
import { and, eq, ne } from "drizzle-orm";

import { isReservedBlogSlug, normalizeBlogDescription, normalizeBlogSlug, normalizeBlogSortOrder, normalizeBlogTitle } from "#server/utils/blog";
import { normalizeId } from "#server/utils/normalizers/ids";
import { requireAuth } from "#server/utils/middleware/auth";

export default defineEventHandler(async (event) => {
	const identity = await requireAuth(event, { min_level: 6 });
	const db = useDb(event);
	const id = normalizeId(event.context.params?.id);

	if (!id) {
		throw createError({
			statusCode: 400,
			statusMessage: "Invalid section id",
		});
	}

	const [current] = await db
		.select()
		.from(blogSections)
		.where(eq(blogSections.id, id))
		.limit(1);

	if (!current) {
		throw createError({
			statusCode: 404,
			statusMessage: "Section not found",
		});
	}

	const body = await readBody(event);
	if (!body || typeof body !== "object") {
		throw createError({ statusCode: 400, statusMessage: "Missing payload" });
	}

	const slug = normalizeBlogSlug(body.slug);
	const title = normalizeBlogTitle(body.title);
	const description = normalizeBlogDescription(body.description);
	const sortOrder = normalizeBlogSortOrder(body.sortOrder);
	const parentId =
		body.parentId === undefined
			? current.parentId
			: normalizeId(body.parentId);

	if (current.parentId === null) {
		if (slug !== current.slug || parentId !== null) {
			throw createError({
				statusCode: 400,
				statusMessage: "Root section slugs and parents cannot be changed",
			});
		}
	} else if (!parentId) {
		throw createError({
			statusCode: 400,
			statusMessage: "Only root sections can have no parent",
		});
	}

	if (parentId) {
		const allSections = await db
			.select({ id: blogSections.id, parentId: blogSections.parentId })
			.from(blogSections);
		const descendants = new Set([current.id]);
		let changed = true;

		while (changed) {
			changed = false;
			for (const section of allSections) {
				if (
					section.parentId &&
					descendants.has(section.parentId) &&
					!descendants.has(section.id)
				) {
					descendants.add(section.id);
					changed = true;
				}
			}
		}

		if (descendants.has(parentId)) {
			throw createError({
				statusCode: 400,
				statusMessage: "A section cannot be moved inside itself",
			});
		}

		const [parent] = await db
			.select({ id: blogSections.id })
			.from(blogSections)
			.where(eq(blogSections.id, parentId))
			.limit(1);

		if (!parent) {
			throw createError({
				statusCode: 404,
				statusMessage: "Parent section not found",
			});
		}
	}

	const [duplicateSection] = await db
		.select({ id: blogSections.id })
		.from(blogSections)
		.where(and(eq(blogSections.slug, slug), ne(blogSections.id, id)))
		.limit(1);
	const [duplicatePage] = parentId
		? await db
				.select({ id: blogPages.id })
				.from(blogPages)
				.where(
					and(
						eq(blogPages.sectionId, parentId),
						eq(blogPages.slug, slug),
					),
				)
				.limit(1)
		: [];

	if (
		duplicateSection ||
		duplicatePage ||
		(await isReservedBlogSlug(db, parentId, slug))
	) {
		throw createError({
			statusCode: 409,
			statusMessage: "This slug is already in use",
		});
	}

	const [section] = await db
		.update(blogSections)
		.set({
			parentId,
			slug,
			title,
			description,
			sortOrder,
			updatedBy: identity.profileId,
			updatedAt: new Date(),
		})
		.where(eq(blogSections.id, id))
		.returning();

	if (!section) {
		throw createError({
			statusCode: 500,
			statusMessage: "Failed to update section",
		});
	}

	return { status: "ok", section };
});
