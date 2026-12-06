<script setup lang="ts">
import {
	ArrowLeftIcon,
	ArrowRightIcon,
	ChevronRightIcon,
	DocumentTextIcon,
	FolderIcon,
	PencilSquareIcon,
	PlusIcon,
} from "@heroicons/vue/24/outline";

import { BLOG_ROOTS, type BlogRootSlug } from "~~/shared/consts/blog";
import type { BlogContent } from "~~/shared/models/blog";

import { formatBlogDate } from "~/utils/blog";

import Box from "~/components/base/Box.vue";
import Button from "~/components/Button.vue";
import EmptyData from "~/components/layout/EmptyData.vue";
import TabBar from "~/components/TabBar.vue";

const props = defineProps<{
	root: BlogRootSlug;
}>();

const { $api, $md } = useNuxtApp();
const { session } = useAuthSession();
const route = useRoute();

const isEditor = computed(() => (session.value?.profile.level ?? 0) >= 6);
const editorData = isEditor.value ? await useBlogEditorData() : null;

const rootMeta = computed(
	() => BLOG_ROOTS.find((root) => root.slug === props.root) ?? BLOG_ROOTS[0],
);

const rootTabs = BLOG_ROOTS.map((root) => ({
	name: root.title,
	value: root.slug,
}));

const contentPath = computed(() => {
	const value = route.params.path;
	const segments = Array.isArray(value)
		? value
		: typeof value === "string"
			? value.split("/")
			: [];

	return [props.root, ...segments].filter(Boolean).join("/");
});

const { data, pending, error } = await useAsyncData(
	`blog-content-${props.root}`,
	() =>
		$api<BlogContent>("/blog/content", {
			query: { path: contentPath.value },
		}),
	{ watch: [contentPath] },
);

const pageContent = computed(() =>
	data.value?.type === "page" ? data.value : null,
);

const sectionContent = computed(() =>
	data.value?.type === "section" ? data.value : null,
);

const editableIndexPage = computed(
	() =>
		editorData?.data.value?.pages.find(
			(page) =>
				page.sectionId === sectionContent.value?.section.id &&
				page.isIndex,
		) ??
		sectionContent.value?.indexPage ??
		null,
);

const sectionPath = computed(
	() => data.value?.breadcrumbs.map((item) => item.slug) ?? [props.root],
);

const breadcrumbUrl = (index: number) =>
	`/${sectionPath.value.slice(0, index + 1).join("/")}`;

const childUrl = (slug: string) => `/${[...sectionPath.value, slug].join("/")}`;

const isBlog = computed(() => props.root === "blog");

const errorTitle = computed(() =>
	error.value?.statusCode === 404
		? "Page introuvable"
		: "Contenu indisponible",
);

const errorMessage = computed(() =>
	error.value?.statusCode === 404
		? "Cette page n'existe pas ou n'est plus publiée."
		: "Impossible de charger le contenu. Réessayez dans un instant.",
);

const headerTitle = computed(
	() =>
		pageContent.value?.page.title ??
		sectionContent.value?.indexPage?.title ??
		sectionContent.value?.section.title ??
		rootMeta.value.title,
);

const headerDescription = computed(() => {
	if (pageContent.value || sectionContent.value?.indexPage) return null;

	return (
		sectionContent.value?.section.description ??
		(error.value ? null : rootMeta.value.description)
	);
});

const publicationDate = computed(() =>
	formatBlogDate(pageContent.value?.page.publishedAt),
);

// Affiché seulement si la page a été modifiée un autre jour que sa publication.
const updateDate = computed(() => {
	const page = pageContent.value?.page;
	if (!page?.publishedAt) return "";

	const published = new Date(page.publishedAt).toDateString();
	const updated = new Date(page.updatedAt).toDateString();

	return published === updated ? "" : formatBlogDate(page.updatedAt);
});

const previousLabel = computed(() =>
	isBlog.value ? "Article plus récent" : "Précédent",
);

const nextLabel = computed(() =>
	isBlog.value ? "Article plus ancien" : "Suivant",
);

useHead(() => ({
	title: `${headerTitle.value} | Ademyst`,
	meta: [
		{
			name: "description",
			content:
				pageContent.value?.page.summary ??
				sectionContent.value?.indexPage?.summary ??
				sectionContent.value?.section.description ??
				rootMeta.value.description,
		},
	],
}));
</script>

<template>
	<Teleport to="#header">
		<div class="flex flex-col items-center gap-3">
			<h1 class="text-3xl font-bold text-center font-title">
				{{ headerTitle }}
			</h1>
			<p
				v-if="headerDescription"
				class="max-w-xl text-center text-muted"
			>
				{{ headerDescription }}
			</p>
			<TabBar
				:model-value="root"
				:tabs="rootTabs"
				@update:model-value="(value) => navigateTo(`/${value}`)"
			/>
		</div>
	</Teleport>

	<!-- Chargement -->
	<Box v-if="pending" class="animate-pulse" aria-busy="true">
		<div class="h-6 w-2/3 rounded-full bg-muted-background" />
		<div class="h-4 w-full rounded-full bg-muted-background" />
		<div class="h-4 w-5/6 rounded-full bg-muted-background" />
	</Box>

	<!-- Page -->
	<template v-else-if="pageContent">
		<nav
			aria-label="Fil d'Ariane"
			class="flex flex-wrap items-center gap-1 px-8 text-sm text-muted"
		>
			<template
				v-for="(breadcrumb, index) in pageContent.breadcrumbs"
				:key="breadcrumb.id"
			>
				<RouterLink
					:to="breadcrumbUrl(index)"
					class="hover:text-primary hover:underline"
				>
					{{ breadcrumb.title }}
				</RouterLink>
				<ChevronRightIcon class="h-4 w-4" />
			</template>
			<span class="text-surface-text">{{ pageContent.page.title }}</span>
		</nav>

		<div v-if="isEditor" class="flex justify-end">
			<Button
				label="Modifier la page"
				:icon="PencilSquareIcon"
				variant="secondary"
				size="small"
				:handler="`/blog/editor/pages/${pageContent.page.id}`"
			/>
		</div>

		<Box>
			<p class="text-sm text-surface-text-muted">
				Publié le {{ publicationDate }}
				<template v-if="updateDate"> · Mis à jour le {{ updateDate }}</template>
			</p>
			<p v-if="pageContent.page.summary" class="text-lg">
				{{ pageContent.page.summary }}
			</p>
		</Box>

		<Box>
			<div
				class="post-content -mx-2 md:-mx-4"
				v-html="$md.render(pageContent.page.content)"
			/>
		</Box>

		<div
			v-if="pageContent.previous || pageContent.next"
			class="grid grid-cols-1 gap-2 sm:grid-cols-2"
		>
			<RouterLink
				v-if="pageContent.previous"
				:to="childUrl(pageContent.previous.slug)"
				class="block"
			>
				<Box
					scale="sm"
					layout="horizontal"
					class="h-full items-center transition-colors hover:border-primary"
				>
					<ArrowLeftIcon class="h-5 w-5 shrink-0 text-primary" />
					<div class="min-w-0">
						<p class="text-sm text-surface-text-muted">
							{{ previousLabel }}
						</p>
						<p class="font-medium font-title">
							{{ pageContent.previous.title }}
						</p>
					</div>
				</Box>
			</RouterLink>
			<span v-else class="max-sm:hidden" />

			<RouterLink
				v-if="pageContent.next"
				:to="childUrl(pageContent.next.slug)"
				class="block"
			>
				<Box
					scale="sm"
					layout="horizontal"
					class="h-full items-center justify-end text-right transition-colors hover:border-primary"
				>
					<div class="min-w-0">
						<p class="text-sm text-surface-text-muted">
							{{ nextLabel }}
						</p>
						<p class="font-medium font-title">
							{{ pageContent.next.title }}
						</p>
					</div>
					<ArrowRightIcon class="h-5 w-5 shrink-0 text-primary" />
				</Box>
			</RouterLink>
		</div>
	</template>

	<!-- Section -->
	<template v-else-if="sectionContent">
		<nav
			v-if="sectionContent.breadcrumbs.length > 1"
			aria-label="Fil d'Ariane"
			class="flex flex-wrap items-center gap-1 px-8 text-sm text-muted"
		>
			<template
				v-for="(breadcrumb, index) in sectionContent.breadcrumbs"
				:key="breadcrumb.id"
			>
				<RouterLink
					v-if="index < sectionContent.breadcrumbs.length - 1"
					:to="breadcrumbUrl(index)"
					class="hover:text-primary hover:underline"
				>
					{{ breadcrumb.title }}
				</RouterLink>
				<span v-else class="text-surface-text">
					{{ breadcrumb.title }}
				</span>
				<ChevronRightIcon
					v-if="index < sectionContent.breadcrumbs.length - 1"
					class="h-4 w-4"
				/>
			</template>
		</nav>

		<div v-if="isEditor" class="flex flex-wrap justify-end gap-2">
			<Button
				v-if="editableIndexPage"
				label="Modifier l'index"
				:icon="PencilSquareIcon"
				variant="secondary"
				size="small"
				:handler="`/blog/editor/pages/${editableIndexPage.id}`"
			/>
			<Button
				v-else
				label="Créer une page d'index"
				:icon="PlusIcon"
				variant="secondary"
				size="small"
				:handler="`/blog/editor/pages/new?section=${sectionContent.section.id}&index=true`"
			/>
			<Button
				label="Modifier la section"
				:icon="PencilSquareIcon"
				variant="secondary"
				size="small"
				:handler="`/blog/editor/sections/${sectionContent.section.id}`"
			/>
			<Button
				label="Nouvelle page"
				:icon="PlusIcon"
				size="small"
				:handler="`/blog/editor/pages/new?section=${sectionContent.section.id}`"
			/>
		</div>

		<Box v-if="sectionContent.indexPage">
			<p
				v-if="sectionContent.indexPage.summary"
				class="mb-4 text-lg text-muted"
			>
				{{ sectionContent.indexPage.summary }}
			</p>
			<div
				class="post-content -mx-2 md:-mx-4"
				v-html="$md.render(sectionContent.indexPage.content)"
			/>
		</Box>

		<section
			v-if="sectionContent.subsections.length"
			class="grid grid-cols-1 gap-2 sm:grid-cols-2"
		>
			<RouterLink
				v-for="subsection in sectionContent.subsections"
				:key="subsection.id"
				:to="childUrl(subsection.slug)"
				class="block"
			>
				<Box
					scale="sm"
					layout="horizontal"
					class="h-full items-center transition-transform duration-200 hover:scale-101"
				>
					<FolderIcon class="h-8 w-8 shrink-0 text-primary" />
					<div class="min-w-0 grow">
						<h2 class="text-lg font-medium font-title">
							{{ subsection.title }}
						</h2>
						<p
							v-if="subsection.description"
							class="text-sm text-surface-text-muted line-clamp-2"
						>
							{{ subsection.description }}
						</p>
					</div>
					<ChevronRightIcon
						class="h-5 w-5 shrink-0 text-surface-text-muted"
					/>
				</Box>
			</RouterLink>
		</section>

		<!-- Blog : cartes d'articles -->
		<section
			v-if="isBlog && sectionContent.pages.length"
			class="flex flex-col gap-2"
		>
			<RouterLink
				v-for="listedPage in sectionContent.pages"
				:key="listedPage.id"
				:to="childUrl(listedPage.slug)"
				class="block"
			>
				<Box class="transition-colors hover:border-primary">
					<p class="text-sm text-surface-text-muted">
						{{ formatBlogDate(listedPage.publishedAt) }}
					</p>
					<h2 class="text-2xl font-bold font-title">
						{{ listedPage.title }}
					</h2>
					<p v-if="listedPage.summary" class="text-muted">
						{{ listedPage.summary }}
					</p>
					<span
						class="flex items-center gap-1 text-sm font-medium text-primary"
					>
						Lire l'article
						<ArrowRightIcon class="h-4 w-4" />
					</span>
				</Box>
			</RouterLink>
		</section>

		<!-- Presse et aide : liste de pages -->
		<Box
			v-else-if="sectionContent.pages.length"
			layout="vertical-divide"
			scale="sm"
			class="overflow-hidden"
		>
			<RouterLink
				v-for="listedPage in sectionContent.pages"
				:key="listedPage.id"
				:to="childUrl(listedPage.slug)"
				class="flex items-center gap-3 p-4 transition-colors hover:bg-primary/5 sm:p-5"
			>
				<DocumentTextIcon class="h-6 w-6 shrink-0 text-primary" />
				<div class="min-w-0 grow">
					<p class="font-medium font-title">
						{{ listedPage.title }}
					</p>
					<p
						v-if="listedPage.summary"
						class="text-sm text-surface-text-muted line-clamp-2"
					>
						{{ listedPage.summary }}
					</p>
				</div>
				<ChevronRightIcon
					class="h-5 w-5 shrink-0 text-surface-text-muted"
				/>
			</RouterLink>
		</Box>

		<div
			v-if="
				!sectionContent.subsections.length &&
					!sectionContent.pages.length &&
					!sectionContent.indexPage
			"
			class="flex flex-col items-center gap-4 py-8"
		>
			<EmptyData
				title="Rien à lire pour l'instant"
				message="Cette section ne contient pas encore de contenu publié."
			/>
			<Button
				v-if="isEditor"
				label="Créer une page"
				:icon="PlusIcon"
				:handler="`/blog/editor/pages/new?section=${sectionContent.section.id}`"
			/>
		</div>
	</template>

	<!-- Erreur -->
	<div v-else class="flex flex-col items-center gap-4 py-8">
		<EmptyData :title="errorTitle" :message="errorMessage" />
		<Button
			:label="`Retour à ${rootMeta.title}`"
			variant="secondary"
			:handler="`/${root}`"
		/>
	</div>
</template>
