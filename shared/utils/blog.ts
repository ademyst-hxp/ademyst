import { BLOG_LIMITS } from "../consts/blog";

/** "Premiers pas : créer son compte !" → "premiers-pas-creer-son-compte" */
export function slugifyBlogTitle(value: string): string {
	return value
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/[œŒ]/g, "oe")
		.replace(/[æÆ]/g, "ae")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, BLOG_LIMITS.slug)
		.replace(/-+$/g, "");
}
