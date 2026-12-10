import type { useDb } from "#server/db";
import { blogSections } from "#server/db/schema/blog";
import { and, eq, isNull } from "drizzle-orm";

import {
	BLOG_LIMITS,
	BLOG_RESERVED_SLUGS,
	BLOG_SLUG_PATTERN,
} from "~~/shared/consts/blog";

type Db = ReturnType<typeof useDb>;

/**
 * Vrai si `slug` entre en conflit avec une route de l'application dans la
 * section `parentId` (ex. /blog/editor est la route de l'éditeur).
 */
export async function isReservedBlogSlug(
	db: Db,
	parentId: string | null,
	slug: string,
): Promise<boolean> {
	if (!parentId || !(BLOG_RESERVED_SLUGS as readonly string[]).includes(slug)) {
		return false;
	}

	const [blogRoot] = await db
		.select({ id: blogSections.id })
		.from(blogSections)
		.where(and(isNull(blogSections.parentId), eq(blogSections.slug, "blog")))
		.limit(1);

	return blogRoot?.id === parentId;
}

export function normalizeBlogSlug(value: unknown): string {
	if (typeof value !== "string") {
		throw createError({
			statusCode: 400,
			statusMessage: "Invalid slug",
		});
	}

	const slug = value.trim().toLowerCase();

	if (slug.length > BLOG_LIMITS.slug || !BLOG_SLUG_PATTERN.test(slug)) {
		throw createError({
			statusCode: 400,
			statusMessage: "Invalid slug",
		});
	}

	return slug;
}

export function normalizeBlogTitle(value: unknown): string {
	if (typeof value !== "string") {
		throw createError({
			statusCode: 400,
			statusMessage: "Invalid title",
		});
	}

	const title = value.trim();

	if (!title || title.length > BLOG_LIMITS.title) {
		throw createError({
			statusCode: 400,
			statusMessage: "Invalid title",
		});
	}

	return title;
}

export function normalizeBlogDescription(value: unknown): string | null {
	if (value === undefined || value === null || value === "") return null;

	if (typeof value !== "string" || value.length > 10000) {
		throw createError({
			statusCode: 400,
			statusMessage: "Invalid description",
		});
	}

	return value.trim() || null;
}

export function normalizeBlogContent(value: unknown): string {
	if (typeof value !== "string" || value.length > 500000) {
		throw createError({
			statusCode: 400,
			statusMessage: "Invalid content",
		});
	}

	return value;
}

export function normalizeBlogSortOrder(value: unknown): number {
	if (value === undefined || value === null || value === "") return 0;

	const sortOrder = Number(value);

	if (!Number.isSafeInteger(sortOrder)) {
		throw createError({
			statusCode: 400,
			statusMessage: "Invalid sort order",
		});
	}

	return sortOrder;
}
