export type BlogSection = {
	id: string;
	parentId: string | null;
	slug: string;
	title: string;
	description: string | null;
	sortOrder: number;
	createdBy: string | null;
	updatedBy: string | null;
	createdAt: Date;
	updatedAt: Date;
};

export type BlogPage = {
	id: string;
	sectionId: string;
	slug: string;
	title: string;
	summary: string | null;
	content: string;
	sortOrder: number;
	publishedAt: Date | null;
	isIndex: boolean;
	createdBy: string | null;
	updatedBy: string | null;
	createdAt: Date;
	updatedAt: Date;
};

/** Page sans son contenu : suffisant pour les listes. */
export type BlogPageSummary = Omit<BlogPage, "content">;

export type BlogPageLink = {
	slug: string;
	title: string;
};

export type BlogContent =
	| {
			type: "section";
			section: BlogSection;
			breadcrumbs: BlogSection[];
			subsections: BlogSection[];
			pages: BlogPage[];
			indexPage: BlogPage | null;
	  }
	| {
			type: "page";
			section: BlogSection;
			breadcrumbs: BlogSection[];
			page: BlogPage;
			/** Pages voisines dans la même section (publiées uniquement). */
			previous: BlogPageLink | null;
			next: BlogPageLink | null;
	  };

export type BlogEditorData = {
	sections: BlogSection[];
	pages: BlogPageSummary[];
};
