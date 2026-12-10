import type { BlogEditorData } from "~~/shared/models/blog";

/**
 * Sections et pages (sans contenu) du blog, pour tous les écrans de l'éditeur.
 * La clé est partagée : un `refresh()` met à jour toutes les vues ouvertes.
 */
export function useBlogEditorData() {
	const { $api } = useNuxtApp();

	return useAsyncData("blog-editor", () =>
		$api<BlogEditorData>("/blog/editor"),
	);
}
