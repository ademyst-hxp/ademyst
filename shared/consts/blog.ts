/**
 * Sections racines du blog : elles correspondent aux routes /blog, /press et
 * /help. Source unique utilisée par l'API, le seed, les pages et l'éditeur.
 */
export const BLOG_ROOTS = [
	{
		slug: "blog",
		title: "Blog",
		description:
			"Les nouveautés, les coulisses et les actualités d'Ademyst.",
	},
	{
		slug: "press",
		title: "Presse",
		description:
			"Présentation, chiffres et ressources pour les journalistes et les médias.",
	},
	{
		slug: "help",
		title: "Aide",
		description:
			"Guides et réponses pour bien prendre en main Ademyst.",
	},
] as const;

export type BlogRootSlug = (typeof BLOG_ROOTS)[number]["slug"];

export const BLOG_ROOT_SLUGS = BLOG_ROOTS.map((root) => root.slug) as [
	BlogRootSlug,
	...BlogRootSlug[],
];

export function isBlogRootSlug(value: unknown): value is BlogRootSlug {
	return BLOG_ROOT_SLUGS.includes(value as BlogRootSlug);
}

/** Slug réservé sous /blog : il sert à la route de l'éditeur. */
export const BLOG_RESERVED_SLUGS = ["editor"] as const;

export const BLOG_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const BLOG_LIMITS = {
	title: 160,
	slug: 64,
	summary: 300,
	description: 300,
} as const;
