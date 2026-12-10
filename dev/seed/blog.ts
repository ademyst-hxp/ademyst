import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";

import { blogPages, blogSections } from "../../server/db/schema/blog";
import { generateHexId } from "../../server/utils/ids";

import { BLOG_ROOTS } from "../../shared/consts/blog";

import postgres from "postgres";

/**
 * Initialise le blog :
 *  - les sections racines `blog`, `press` et `help` (indispensables : sans
 *    elles, /blog, /press et /help répondent 404) ;
 *  - quelques contenus d'exemple pour développer l'interface.
 *
 * Le script est idempotent et ne touche jamais à un élément déjà présent :
 * les titres et descriptions modifiés depuis l'éditeur sont conservés.
 *
 * Pour ne créer que les sections racines (ex. en production) :
 *   node --env-file=.env --import=tsx ./dev/seed/blog.ts --roots-only
 */

const rootsOnly = process.argv.includes("--roots-only");
const databaseUrl = process.env.DATABASE_URL;

console.log(
	rootsOnly
		? "Seeding blog root sections."
		: "Seeding blog root sections and sample content.",
);

if (!databaseUrl) {
	throw new Error("No database connection found (DATABASE_URL)");
}

const client = postgres(databaseUrl, {
	prepare: false,
	max: 1,
	fetch_types: false,
});

const db = drizzle(client);

type SectionInput = {
	slug: string;
	title: string;
	description?: string;
	parentId: string | null;
	sortOrder?: number;
};

async function ensureSection(input: SectionInput) {
	const find = async () => {
		const [section] = await db
			.select()
			.from(blogSections)
			.where(eq(blogSections.slug, input.slug))
			.limit(1);

		return section;
	};

	const existing = await find();
	if (existing) return existing;

	await db
		.insert(blogSections)
		.values({
			id: generateHexId(),
			parentId: input.parentId,
			slug: input.slug,
			title: input.title,
			description: input.description ?? null,
			sortOrder: input.sortOrder ?? 0,
		})
		.onConflictDoNothing();

	const created = await find();
	if (!created) {
		throw new Error(`Unable to create the "${input.slug}" section`);
	}

	return created;
}

type PageInput = {
	sectionId: string;
	slug: string;
	title: string;
	summary: string;
	content: string;
	sortOrder?: number;
	isIndex?: boolean;
	/** `null` : brouillon. */
	publishedAt: Date | null;
};

async function ensurePage(input: PageInput) {
	const [existing] = await db
		.select({ id: blogPages.id })
		.from(blogPages)
		.where(
			and(
				eq(blogPages.sectionId, input.sectionId),
				eq(blogPages.slug, input.slug),
			),
		)
		.limit(1);

	if (existing) return;

	await db
		.insert(blogPages)
		.values({
			id: generateHexId(),
			sectionId: input.sectionId,
			slug: input.slug,
			title: input.title,
			summary: input.summary,
			content: input.content.trim(),
			sortOrder: input.sortOrder ?? 0,
			publishedAt: input.publishedAt,
			isIndex: input.isIndex ?? false,
		})
		.onConflictDoNothing();
}

const daysAgo = (days: number) =>
	new Date(Date.now() - days * 24 * 60 * 60 * 1000);

async function seed() {
	try {
		const roots: Record<string, Awaited<ReturnType<typeof ensureSection>>> =
			{};

		for (const root of BLOG_ROOTS) {
			roots[root.slug] = await ensureSection({
				slug: root.slug,
				title: root.title,
				description: root.description,
				parentId: null,
			});
		}

		if (rootsOnly) {
			console.log("Blog root sections seeded successfully.");
			return;
		}

		const blog = roots.blog!;
		const press = roots.press!;
		const help = roots.help!;

		/* -------------------------- Pages d'accueil ------------------------ */

		await ensurePage({
			sectionId: blog.id,
			slug: "index",
			title: "Le blog d'Ademyst",
			summary:
				"Les nouveautés, les coulisses et les actualités d'Ademyst.",
			content: `
Bienvenue sur le blog d'Ademyst.

Vous y trouverez les nouveautés du site, les coulisses de son développement et les annonces destinées à la communauté.
`,
			isIndex: true,
			publishedAt: daysAgo(0),
		});

		await ensurePage({
			sectionId: press.id,
			slug: "index",
			title: "Espace presse",
			summary:
				"Les informations et ressources destinées aux journalistes et aux médias.",
			content: `
Bienvenue dans l'espace presse d'Ademyst.

Cette section rassemble les informations de présentation et les ressources utiles aux journalistes et aux médias. Son contenu pourra être complété depuis l'éditeur du blog.
`,
			isIndex: true,
			publishedAt: daysAgo(0),
		});

		await ensurePage({
			sectionId: help.id,
			slug: "index",
			title: "Centre d'aide",
			summary:
				"Guides et réponses pour bien prendre en main Ademyst.",
			content: `
Bienvenue dans le centre d'aide.

Consultez les sections **Premiers pas** et **Compte et sécurité** pour trouver des guides pratiques et des réponses aux questions courantes.
`,
			isIndex: true,
			publishedAt: daysAgo(0),
		});

		/* ------------------------------- Blog ------------------------------ */

		await ensurePage({
			sectionId: blog.id,
			slug: "bienvenue-sur-le-blog",
			title: "Bienvenue sur le blog d'Ademyst",
			summary:
				"Un espace pour suivre les nouveautés, comprendre les choix de l'équipe et rester au courant de la vie du site.",
			content: `
Bienvenue ! Ce blog est l'endroit où l'équipe d'Ademyst partage ce qui change sur le site.

## Ce que vous y trouverez

- les **nouveautés** et les améliorations déployées ;
- les **coulisses** : pourquoi telle fonctionnalité existe, et comment elle évolue ;
- les **annonces** importantes pour la communauté.

## Une question ?

Le [centre d'aide](/help) répond aux questions les plus courantes. Pour toute demande liée à la presse, rendez-vous sur la [page presse](/press).
`,
			publishedAt: daysAgo(14),
		});

		await ensurePage({
			sectionId: blog.id,
			slug: "idee-d-article",
			title: "Idée d'article (brouillon)",
			summary: "Un brouillon visible uniquement depuis l'éditeur.",
			content: "À rédiger.",
			publishedAt: null,
		});

		/* ------------------------------ Presse ----------------------------- */

		await ensurePage({
			sectionId: press.id,
			slug: "kit-presse",
			title: "Kit presse",
			summary:
				"Logos, visuels et éléments de présentation à destination des médias.",
			content: "À compléter avec les ressources officielles.",
			publishedAt: null,
		});

		/* ------------------------------- Aide ------------------------------ */

		const gettingStarted = await ensureSection({
			slug: "premiers-pas",
			title: "Premiers pas",
			description: "Créer son profil, publier et trouver des personnes à suivre.",
			parentId: help.id,
			sortOrder: 1,
		});

		const account = await ensureSection({
			slug: "compte-et-securite",
			title: "Compte et sécurité",
			description:
				"Gérer son compte, ses données, sa confidentialité et ses notifications.",
			parentId: help.id,
			sortOrder: 2,
		});

		await ensurePage({
			sectionId: gettingStarted.id,
			slug: "personnaliser-son-profil",
			title: "Personnaliser son profil",
			summary: "Modifier votre nom d'affichage, votre bio et vos liens.",
			content: `
Votre profil est la première chose que voient les autres membres.

1. Ouvrez les [paramètres du profil](/settings/profile).
2. Modifiez votre nom d'affichage, votre bio et vos liens.
3. Enregistrez vos modifications.

Vous pouvez aussi afficher ou masquer certains de vos badges depuis [Certifications et badges](/settings/badges).
`,
			sortOrder: 1,
			publishedAt: daysAgo(10),
		});

		await ensurePage({
			sectionId: gettingStarted.id,
			slug: "publier-un-post",
			title: "Publier un post",
			summary: "Rédiger en Markdown et choisir qui peut voir votre publication.",
			content: `
Les posts s'écrivent en **Markdown**. La barre d'outils du champ de texte permet d'ajouter du gras, de l'italique, des liens, des citations, des listes ou du code sans connaître la syntaxe.

## Choisir la visibilité

Avant de publier, indiquez qui peut voir votre post : tout le monde, vos abonnés, vos amis, ou vous seul·e.

## Corriger après coup

Un post déjà publié peut être modifié par la suite.
`,
			sortOrder: 2,
			publishedAt: daysAgo(10),
		});

		await ensurePage({
			sectionId: gettingStarted.id,
			slug: "trouver-des-profils-a-suivre",
			title: "Trouver des profils à suivre",
			summary: "Abonnements, suggestions et classements.",
			content: `
Depuis la page [Découvrir](/discover), deux onglets organisent votre fil :

- **Abonnements** : les publications des profils que vous suivez ;
- **Suggestions** : des publications à découvrir.

Les classements des [publications](/top/posts) et des [membres](/top/users) permettent aussi de découvrir de nouveaux profils.
`,
			sortOrder: 3,
			publishedAt: daysAgo(9),
		});

		await ensurePage({
			sectionId: account.id,
			slug: "gerer-son-compte",
			title: "Gérer son compte",
			summary: "Adresse e-mail, mot de passe, export et suppression du compte.",
			content: `
Tout se trouve dans [Compte et accès](/settings/account) :

- changer votre **adresse e-mail** ou votre **mot de passe** ;
- demander un **export de vos données** ;
- **supprimer** votre compte.

Les actions sensibles peuvent vous demander de confirmer votre identité.
`,
			sortOrder: 1,
			publishedAt: daysAgo(8),
		});

		await ensurePage({
			sectionId: account.id,
			slug: "confidentialite-et-notifications",
			title: "Confidentialité et notifications",
			summary: "Contrôler ce qui est visible et ce que vous recevez.",
			content: `
- [Confidentialité](/settings/privacy) : gérez vos réglages de confidentialité.
- [Notifications et mails](/settings/notifications) : choisissez ce qui vous est signalé, dans l'application et par e-mail.
- [Apparence et accessibilité](/settings/appearance) : adaptez l'affichage à vos besoins.
`,
			sortOrder: 2,
			publishedAt: daysAgo(8),
		});

		await ensurePage({
			sectionId: account.id,
			slug: "signaler-un-contenu",
			title: "Signaler un contenu ou un profil",
			summary: "Que faire face à un contenu qui ne respecte pas les règles.",
			content: `
Si un contenu ou un profil ne respecte pas les règles de la communauté, utilisez l'action **Signaler** de sa publication ou de son profil. L'équipe de modération peut alors l'examiner.

Les conditions d'utilisation détaillent ce qui est autorisé : consultez les [CGU](/legal/terms).
`,
			sortOrder: 3,
			publishedAt: daysAgo(7),
		});

		console.log("Blog seeded successfully.");
	} finally {
		await client.end();
	}
}

await seed();
