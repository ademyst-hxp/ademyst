import type {
	BlogPageSummary,
	BlogSection,
} from "~~/shared/models/blog";

/* -------------------------------------------------------------------------- */
/*  Adresses                                                                  */
/* -------------------------------------------------------------------------- */

/** Chemin de slugs d'une section, de la racine jusqu'à elle ("help", "premiers-pas"). */
export function getSectionSlugs(
	sectionId: string,
	sections: BlogSection[],
): string[] {
	const byId = new Map(sections.map((section) => [section.id, section]));
	const slugs: string[] = [];
	const visited = new Set<string>();
	let current = byId.get(sectionId);

	while (current && !visited.has(current.id)) {
		visited.add(current.id);
		slugs.unshift(current.slug);
		current = current.parentId ? byId.get(current.parentId) : undefined;
	}

	return slugs;
}

export function getSectionUrl(sectionId: string, sections: BlogSection[]) {
	return `/${getSectionSlugs(sectionId, sections).join("/")}`;
}

export function getPageUrl(
	page: Pick<BlogPageSummary, "sectionId" | "slug" | "isIndex">,
	sections: BlogSection[],
) {
	const sectionUrl = getSectionUrl(page.sectionId, sections);
	return page.isIndex ? sectionUrl : `${sectionUrl}/${page.slug}`;
}

/** Slug de la racine qui contient la section (ou "blog" par défaut). */
export function getRootSlug(sectionId: string, sections: BlogSection[]) {
	return getSectionSlugs(sectionId, sections)[0] ?? "blog";
}

/* -------------------------------------------------------------------------- */
/*  Arbre éditorial                                                           */
/* -------------------------------------------------------------------------- */

export type BlogTreeRow =
	| { type: "section"; depth: number; section: BlogSection; pageCount: number }
	| { type: "page"; depth: number; page: BlogPageSummary };

/**
 * Aplatit une racine en lignes ordonnées : chaque section est suivie de ses
 * pages puis de ses sous-sections, avec sa profondeur pour l'indentation.
 */
export function buildBlogTree(
	rootId: string,
	sections: BlogSection[],
	pages: BlogPageSummary[],
): BlogTreeRow[] {
	const rows: BlogTreeRow[] = [];
	const visited = new Set<string>();

	const walk = (section: BlogSection, depth: number) => {
		if (visited.has(section.id)) return;
		visited.add(section.id);

		const ownPages = pages.filter((page) => page.sectionId === section.id);

		rows.push({ type: "section", depth, section, pageCount: ownPages.length });

		for (const page of ownPages) {
			rows.push({ type: "page", depth: depth + 1, page });
		}

		const children = sections
			.filter((candidate) => candidate.parentId === section.id)
			.sort(
				(a, b) =>
					a.sortOrder - b.sortOrder || a.title.localeCompare(b.title, "fr"),
			);

		for (const child of children) walk(child, depth + 1);
	};

	const root = sections.find((section) => section.id === rootId);
	if (root) walk(root, 0);

	return rows;
}

/** Sections qui ne peuvent pas devenir le parent de `sectionId` (elle-même et ses descendantes). */
export function getSectionDescendantIds(
	sectionId: string,
	sections: BlogSection[],
): Set<string> {
	const ids = new Set<string>([sectionId]);
	let changed = true;

	while (changed) {
		changed = false;
		for (const section of sections) {
			if (section.parentId && ids.has(section.parentId) && !ids.has(section.id)) {
				ids.add(section.id);
				changed = true;
			}
		}
	}

	return ids;
}

/** Options de sélecteur : "Aide › Premiers pas". */
export function getSectionOptions(
	sections: BlogSection[],
	excluded: Set<string> = new Set(),
) {
	return sections
		.filter((section) => !excluded.has(section.id))
		.map((section) => ({
			value: section.id,
			label: getSectionTitles(section.id, sections).join(" › "),
		}))
		.sort((a, b) => a.label.localeCompare(b.label, "fr"));
}

function getSectionTitles(sectionId: string, sections: BlogSection[]) {
	const byId = new Map(sections.map((section) => [section.id, section]));
	const titles: string[] = [];
	const visited = new Set<string>();
	let current = byId.get(sectionId);

	while (current && !visited.has(current.id)) {
		visited.add(current.id);
		titles.unshift(current.title);
		current = current.parentId ? byId.get(current.parentId) : undefined;
	}

	return titles;
}

/* -------------------------------------------------------------------------- */
/*  Dates                                                                     */
/* -------------------------------------------------------------------------- */

export function formatBlogDate(value: string | Date | null | undefined) {
	if (!value) return "";

	return new Date(value).toLocaleDateString("fr-FR", {
		day: "numeric",
		month: "long",
		year: "numeric",
	});
}

/* -------------------------------------------------------------------------- */
/*  Erreurs d'API                                                             */
/* -------------------------------------------------------------------------- */

const API_ERRORS: Record<string, string> = {
	"Invalid slug":
		"L'adresse est invalide : utilisez uniquement des minuscules, des chiffres et des tirets.",
	"Invalid title": "Le titre est obligatoire (160 caractères maximum).",
	"Invalid description": "La description est trop longue.",
	"Invalid content": "Le contenu est invalide ou trop long.",
	"Invalid sort order": "L'ordre d'affichage doit être un nombre entier.",
	"This slug is already in use":
		"Cette adresse est déjà utilisée par une autre section ou page.",
	"This slug is already in use in the section":
		"Cette adresse est déjà utilisée dans cette section.",
	"Published pages require content":
		"Une page publiée doit avoir du contenu.",
	"This section already has an index page":
		"Cette section possède déjà une page d'index. Modifiez ou désactivez d'abord son index.",
	"Root sections cannot be deleted":
		"Les sections racines ne peuvent pas être supprimées.",
	"Root section slugs and parents cannot be changed":
		"L'adresse et le parent d'une section racine ne peuvent pas être modifiés.",
	"Only root sections can have no parent":
		"Cette section doit avoir un parent.",
	"A section cannot be moved inside itself":
		"Une section ne peut pas être déplacée dans elle-même ou l'une de ses sous-sections.",
	"Move or delete its contents before deleting this section":
		"Déplacez ou supprimez d'abord le contenu de cette section.",
	"Section not found": "Cette section n'existe plus.",
	"Parent section not found": "La section parente n'existe plus.",
	"Page not found": "Cette page n'existe plus.",
};

type ApiErrorLike = {
	statusMessage?: string;
	message?: string;
	data?: { statusMessage?: string; message?: string };
	response?: { _data?: { statusMessage?: string; message?: string } };
};

export function getBlogErrorMessage(error: unknown, fallback: string) {
	const source = (error ?? {}) as ApiErrorLike;
	const data = source.data ?? source.response?._data;
	const raw = data?.statusMessage ?? source.statusMessage ?? data?.message;

	if (raw && API_ERRORS[raw]) return API_ERRORS[raw];

	return fallback;
}
