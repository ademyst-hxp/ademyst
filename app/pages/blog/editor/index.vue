<script setup lang="ts">
import {
	ChevronRightIcon,
	DocumentTextIcon,
	EyeIcon,
	FolderIcon,
	PencilSquareIcon,
	PlusIcon,
} from "@heroicons/vue/24/outline";

import {
	BLOG_ROOTS,
	isBlogRootSlug,
	type BlogRootSlug,
} from "~~/shared/consts/blog";

import { buildBlogTree, formatBlogDate, getPageUrl } from "~/utils/blog";

import Box from "~/components/base/Box.vue";
import StatusLabel from "~/components/elements/blog/StatusLabel.vue";
import Warning from "~/components/banners/Warning.vue";
import Button from "~/components/Button.vue";
import EmptyData from "~/components/layout/EmptyData.vue";
import TabBar from "~/components/TabBar.vue";

definePageMeta({
	title: "Édition du blog | Ademyst",
	layout: "blog",
	middleware: ["blog-editor"],
});

useHead({
	title: "Édition du blog | Ademyst",
	meta: [{ name: "robots", content: "noindex, nofollow" }],
});

const route = useRoute();
const { data, pending, error } = await useBlogEditorData();

const sections = computed(() => data.value?.sections ?? []);
const pages = computed(() => data.value?.pages ?? []);

const root = computed<BlogRootSlug>(() => {
	const value = route.query.root;
	return isBlogRootSlug(value) ? value : "blog";
});

const rootTabs = BLOG_ROOTS.map((item) => ({
	name: item.title,
	value: item.slug,
}));

const rootSection = computed(
	() =>
		sections.value.find(
			(section) =>
				section.parentId === null && section.slug === root.value,
		) ?? null,
);

const rows = computed(() =>
	rootSection.value
		? buildBlogTree(rootSection.value.id, sections.value, pages.value)
		: [],
);

const pageRows = computed(() =>
	rows.value.flatMap((row) => (row.type === "page" ? [row.page] : [])),
);

const draftCount = computed(
	() => pageRows.value.filter((page) => !page.publishedAt).length,
);

const isEmpty = computed(() => rows.value.length <= 1);

// Indentation : 1rem de base + 1.5rem par niveau
const indent = (depth: number) => ({
	paddingLeft: `calc(1rem + ${depth * 1.5}rem)`,
});

const sectionPath = (sectionId: string) => {
	const slugs: string[] = [];
	let current = sections.value.find((section) => section.id === sectionId);
	const visited = new Set<string>();

	while (current && !visited.has(current.id)) {
		visited.add(current.id);
		slugs.unshift(current.slug);
		current = current.parentId
			? sections.value.find((section) => section.id === current!.parentId)
			: undefined;
	}

	return `/${slugs.join("/")}`;
};

const selectRoot = (value: string) =>
	navigateTo({ query: { root: value } }, { replace: true });
</script>

<template>
	<Teleport to="#header">
		<div class="flex flex-col items-center gap-3">
			<h1 class="text-3xl font-bold text-center font-title">
				Édition du blog
			</h1>
			<TabBar
				:model-value="root"
				:tabs="rootTabs"
				@update:model-value="selectRoot"
			/>
		</div>
	</Teleport>

	<Box v-if="pending && !data" class="animate-pulse" aria-busy="true">
		<div class="h-6 w-1/2 rounded-full bg-muted-background" />
		<div class="h-4 w-full rounded-full bg-muted-background" />
		<div class="h-4 w-3/4 rounded-full bg-muted-background" />
	</Box>

	<div v-else-if="error" class="flex flex-col items-center gap-4 py-8">
		<EmptyData
			title="Chargement impossible"
			message="Le contenu éditorial n'a pas pu être chargé. Réessayez dans un instant."
		/>
	</div>

	<Warning v-else-if="!rootSection" title="Section racine introuvable">
		La section « {{ root }} » n'existe pas dans la base de données. Lancez
		le seed du blog (<code>npm run db:seed</code>) pour la créer.
	</Warning>

	<template v-else>
		<div class="flex flex-wrap items-center gap-2">
			<Button
				label="Nouvelle page"
				:icon="PlusIcon"
				:handler="`/blog/editor/pages/new?section=${rootSection.id}`"
			/>
			<Button
				label="Nouvelle section"
				variant="secondary"
				:handler="`/blog/editor/sections/new?parent=${rootSection.id}`"
			/>
			<div class="grow" />
			<Button
				label="Voir le site"
				:icon="EyeIcon"
				variant="link"
				:handler="`/${root}`"
			/>
		</div>

		<p class="px-8 text-sm text-muted">
			{{ pageRows.length }}
			{{ pageRows.length > 1 ? "pages" : "page" }}
			<template v-if="draftCount">
				dont {{ draftCount }}
				{{ draftCount > 1 ? "brouillons" : "brouillon" }}
			</template>
		</p>

		<Box layout="vertical-divide" scale="sm" class="overflow-hidden">
			<template
				v-for="row in rows"
				:key="
					row.type === 'section'
						? `s-${row.section.id}`
						: `p-${row.page.id}`
				"
			>
				<!-- Section -->
				<div
					v-if="row.type === 'section'"
					class="flex items-center gap-2 bg-page/30 py-3 pr-3"
					:style="indent(row.depth)"
				>
					<RouterLink
						:to="`/blog/editor/sections/${row.section.id}`"
						class="flex min-w-0 grow items-center gap-3 rounded-xl py-1 transition-colors hover:text-primary"
					>
						<FolderIcon class="h-6 w-6 shrink-0 text-primary" />
						<div class="min-w-0">
							<p class="truncate font-semibold font-title">
								{{ row.section.title }}
							</p>
							<p class="truncate text-xs text-surface-text-muted">
								{{ sectionPath(row.section.id) }}
								·
								{{ row.pageCount }}
								{{ row.pageCount > 1 ? "pages" : "page" }}
							</p>
						</div>
					</RouterLink>
					<Button
						:icon="PlusIcon"
						variant="secondary"
						size="small"
						:aria-label="`Ajouter une page dans ${row.section.title}`"
						:handler="`/blog/editor/pages/new?section=${row.section.id}`"
					/>
					<Button
						:icon="PencilSquareIcon"
						variant="secondary"
						size="small"
						:aria-label="`Modifier la section ${row.section.title}`"
						:handler="`/blog/editor/sections/${row.section.id}`"
					/>
				</div>

				<!-- Page -->
				<div
					v-else
					class="flex items-center gap-2 py-3 pr-3 transition-colors hover:bg-primary/5"
					:style="indent(row.depth)"
				>
					<RouterLink
						:to="`/blog/editor/pages/${row.page.id}`"
						class="flex min-w-0 grow items-center gap-3 py-1"
					>
						<DocumentTextIcon
							class="h-6 w-6 shrink-0"
							:class="
								row.page.publishedAt
									? 'text-surface-text'
									: 'text-surface-text-muted'
							"
						/>
						<div class="min-w-0 grow">
							<p class="truncate font-medium">
								{{ row.page.title }}
								<span
									v-if="row.page.isIndex"
									class="ml-1 text-xs font-normal text-primary"
								>
									(index)
								</span>
							</p>
							<p class="truncate text-xs text-surface-text-muted">
								Modifiée le
								{{ formatBlogDate(row.page.updatedAt) }}
							</p>
						</div>
						<StatusLabel :published="!!row.page.publishedAt" />
						<ChevronRightIcon
							class="h-5 w-5 shrink-0 text-surface-text-muted"
						/>
					</RouterLink>
					<Button
						v-if="row.page.publishedAt"
						:icon="EyeIcon"
						variant="secondary"
						size="small"
						:aria-label="`Voir la page ${row.page.title}`"
						:handler="getPageUrl(row.page, sections)"
					/>
				</div>
			</template>
		</Box>

		<div v-if="isEmpty" class="flex flex-col items-center gap-4 py-8">
			<EmptyData
				title="Rien ici pour l'instant"
				message="Créez une première page ou organisez le contenu en sections."
			/>
		</div>
	</template>
</template>
