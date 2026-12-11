<script setup lang="ts">
import {
	EyeIcon,
	H2Icon,
	H3Icon,
	PencilSquareIcon,
	TrashIcon,
} from "@heroicons/vue/24/outline";
import { onBeforeRouteLeave } from "vue-router";

import { BLOG_LIMITS, BLOG_SLUG_PATTERN } from "~~/shared/consts/blog";
import type { BlogPage } from "~~/shared/models/blog";
import { slugifyBlogTitle } from "~~/shared/utils/blog";

import type { TextareaAction } from "~/utils/textarea";
import {
	getBlogErrorMessage,
	getPageUrl,
	getRootSlug,
	getSectionOptions,
	getSectionUrl,
} from "~/utils/blog";

import Box from "~/components/base/Box.vue";
import FilterSelect from "~/components/forms/FilterSelect.vue";
import Info from "~/components/banners/Info.vue";
import Warning from "~/components/banners/Warning.vue";
import StatusLabel from "~/components/elements/blog/StatusLabel.vue";
import Button from "~/components/Button.vue";
import Dialog from "~/components/Dialog.vue";
import EmptyData from "~/components/layout/EmptyData.vue";
import InlineSelect from "~/components/InlineSelect.vue";
import Input from "~/components/Input.vue";

const props = defineProps<{
	/** Absent : création d'une nouvelle page. */
	pageId?: string;
	/** Section présélectionnée à la création. */
	initialSectionId?: string;
	/** Créer directement une page d'index depuis la page publique d'une section. */
	initialIsIndex?: boolean;
}>();

const { $api, $md } = useNuxtApp();
const route = useRoute();

const { data: editor, refresh: refreshEditor } = await useBlogEditorData();
const sections = computed(() => editor.value?.sections ?? []);

const loadedPage = props.pageId
	? await useAsyncData(`blog-page-${props.pageId}`, () =>
			$api<{ page: BlogPage }>(`/blog/pages/${props.pageId}`),
		)
	: null;

const notFound = computed(() => !!props.pageId && !loadedPage?.data.value);

/* -------------------------------------------------------------------------- */
/*  État du formulaire                                                        */
/* -------------------------------------------------------------------------- */

const isNew = !props.pageId;
const existing = loadedPage?.data.value?.page ?? null;

const defaultSectionId = () => {
	if (
		props.initialSectionId &&
		sections.value.some((section) => section.id === props.initialSectionId)
	) {
		return props.initialSectionId;
	}

	return (
		sections.value.find(
			(section) => section.parentId === null && section.slug === "blog",
		)?.id ??
		sections.value[0]?.id ??
		""
	);
};

const form = reactive({
	title: existing?.title ?? "",
	slug: existing?.slug ?? "",
	summary: existing?.summary ?? "",
	content: existing?.content ?? "",
	sectionId: existing?.sectionId ?? defaultSectionId(),
	sortOrder: existing?.sortOrder ?? 0,
	isIndex: existing?.isIndex ?? props.initialIsIndex ?? false,
});

const isPublished = ref(existing ? existing.publishedAt !== null : false);

// Tant que l'adresse n'a pas été modifiée à la main, elle suit le titre.
const slugFollowsTitle = ref(isNew);

watch(
	() => form.title,
	(title) => {
		if (slugFollowsTitle.value) form.slug = slugifyBlogTitle(title);
	},
);

const onSlugInput = (value: unknown) => {
	slugFollowsTitle.value = false;
	form.slug = String(value ?? "");
};

const resetSlug = () => {
	slugFollowsTitle.value = true;
	form.slug = slugifyBlogTitle(form.title);
};

const snapshot = () =>
	JSON.stringify({ ...form, sortOrder: Number(form.sortOrder) || 0 });

const baseline = ref(snapshot());
const dirty = computed(() => snapshot() !== baseline.value);

/* -------------------------------------------------------------------------- */
/*  Données dérivées                                                          */
/* -------------------------------------------------------------------------- */

const sectionOptions = computed(() => getSectionOptions(sections.value));

const rootSlug = computed(() => getRootSlug(form.sectionId, sections.value));

const backUrl = computed(() => `/blog/editor?root=${rootSlug.value}`);

const pageUrl = computed(() =>
	form.isIndex
		? getSectionUrl(form.sectionId, sections.value)
		: `${getSectionUrl(form.sectionId, sections.value)}/${form.slug || "…"}`,
);

const publicUrl = computed(() =>
	!isNew
		? getPageUrl(
				{
					sectionId: form.sectionId,
					slug: form.slug,
					isIndex: form.isIndex,
				},
				sections.value,
			)
		: null,
);

const slugIsValid = computed(() => BLOG_SLUG_PATTERN.test(form.slug));

const canSaveDraft = computed(
	() =>
		form.title.trim().length > 0 &&
		slugIsValid.value &&
		form.sectionId !== "" &&
		form.summary.length <= BLOG_LIMITS.summary,
);

const canPublish = computed(
	() => canSaveDraft.value && form.content.trim().length > 0,
);

/* -------------------------------------------------------------------------- */
/*  Éditeur de contenu                                                        */
/* -------------------------------------------------------------------------- */

const mode = ref("write");

const modeOptions = [
	{ label: "Écrire", value: "write", icon: PencilSquareIcon },
	{ label: "Aperçu", value: "preview", icon: EyeIcon },
];

const headingAction = (level: 2 | 3): TextareaAction => ({
	label: level === 2 ? "Titre" : "Sous-titre",
	icon: level === 2 ? H2Icon : H3Icon,
	handler: ({ selection, value, insert }) => {
		const atLineStart =
			selection.start === 0 || value[selection.start - 1] === "\n";
		const atLineEnd =
			selection.end >= value.length || value[selection.end] === "\n";
		const text = selection.text || "Titre de section";

		insert(
			`${atLineStart ? "" : "\n\n"}${"#".repeat(level)} ${text}${atLineEnd ? "" : "\n\n"}`,
		);
	},
});

const contentActions = [headingAction(2), headingAction(3)];

const renderedContent = computed(() => $md.render(form.content));

/* -------------------------------------------------------------------------- */
/*  Enregistrement                                                            */
/* -------------------------------------------------------------------------- */

const saving = ref(false);
const error = ref<string | null>(null);
const notice = ref<string | null>(
	route.query.saved === "published"
		? "Page publiée."
		: route.query.saved === "draft"
			? "Brouillon enregistré."
			: null,
);

const save = async (publish: boolean) => {
	error.value = null;
	notice.value = null;
	saving.value = true;

	const body = {
		sectionId: form.sectionId,
		slug: form.slug,
		title: form.title.trim(),
		summary: form.summary,
		content: form.content,
		sortOrder: Number(form.sortOrder) || 0,
		isIndex: form.isIndex,
		published: publish,
	};

	try {
		if (props.pageId) {
			const wasPublished = isPublished.value;
			const response = await $api<{ page: BlogPage }>(
				`/blog/pages/${props.pageId}`,
				{ method: "PUT", body },
			);

			isPublished.value = response.page.publishedAt !== null;
			baseline.value = snapshot();
			await refreshEditor();

			notice.value = publish
				? wasPublished
					? "Modifications enregistrées."
					: "Page publiée."
				: wasPublished
					? "Page repassée en brouillon."
					: "Brouillon enregistré.";
		} else {
			const response = await $api<{ page: BlogPage }>("/blog/pages", {
				method: "POST",
				body,
			});

			baseline.value = snapshot();
			await refreshEditor();
			await navigateTo(
				{
					path: `/blog/editor/pages/${response.page.id}`,
					query: { saved: publish ? "published" : "draft" },
				},
				{ replace: true },
			);
		}
	} catch (err) {
		error.value = getBlogErrorMessage(
			err,
			"Impossible d'enregistrer la page. Réessayez dans un instant.",
		);
	} finally {
		saving.value = false;
	}
};

/** Publier, ou enregistrer une page déjà publiée : elle reste en ligne. */
const saveAndPublish = () => save(true);
const saveAsDraft = () => save(false);

/* -------------------------------------------------------------------------- */
/*  Suppression                                                               */
/* -------------------------------------------------------------------------- */

const confirmingDelete = ref(false);
let leaving = false;

const remove = async () => {
	error.value = null;

	try {
		await $api(`/blog/pages/${props.pageId}`, { method: "DELETE" });
		await refreshEditor();
		leaving = true;
		await navigateTo(backUrl.value);
	} catch (err) {
		error.value = getBlogErrorMessage(
			err,
			"Impossible de supprimer la page. Réessayez dans un instant.",
		);
	}
};

/* -------------------------------------------------------------------------- */
/*  Modifications non enregistrées                                            */
/* -------------------------------------------------------------------------- */

const pendingRoute = ref<string | null>(null);

onBeforeRouteLeave((to) => {
	if (leaving || !dirty.value) return true;

	pendingRoute.value = to.fullPath;
	return false;
});

const leaveAnyway = async () => {
	const target = pendingRoute.value;

	pendingRoute.value = null;
	leaving = true;

	if (target) await navigateTo(target);
};

const warnBeforeUnload = (event: BeforeUnloadEvent) => {
	if (dirty.value && !leaving) event.preventDefault();
};

onMounted(() => window.addEventListener("beforeunload", warnBeforeUnload));
onBeforeUnmount(() =>
	window.removeEventListener("beforeunload", warnBeforeUnload),
);
</script>

<template>
	<Teleport to="#header">
		<h1 class="text-3xl font-bold text-center font-title">
			{{ isNew ? "Nouvelle page" : "Modifier la page" }}
		</h1>
	</Teleport>

	<div v-if="notFound" class="flex flex-col items-center gap-4 py-8">
		<EmptyData
			title="Page introuvable"
			message="Cette page n'existe plus : elle a peut-être été supprimée."
		/>
		<Button
			label="Retour à l'édition"
			variant="secondary"
			handler="/blog/editor"
		/>
	</div>

	<section v-else class="flex flex-col gap-2">
		<div class="flex items-center gap-2 px-8">
			<Button
				label="Retour"
				variant="secondary"
				size="small"
				:handler="backUrl"
			/>
			<div class="grow" />
			<StatusLabel v-if="!isNew" :published="isPublished" />
			<Button
				v-if="isPublished && publicUrl"
				label="Voir la page"
				:icon="EyeIcon"
				variant="secondary"
				size="small"
				:handler="publicUrl"
			/>
		</div>

		<Warning v-if="error" title="Enregistrement impossible">
			{{ error }}
		</Warning>
		<Info v-else-if="notice" :title="notice" />

		<Box>
			<Input
				v-model="form.title"
				label="Titre"
				placeholder="Ex. Premiers pas sur Ademyst"
				required
				:max-length="BLOG_LIMITS.title"
			/>

			<Input
				v-model="form.summary"
				type="textarea"
				label="Résumé"
				placeholder="Une ou deux phrases qui donnent envie de lire la suite."
				:max-length="BLOG_LIMITS.summary"
			>
				<template #indications>
					<p class="text-muted">
						Affiché dans les listes et utilisé comme description
						pour les moteurs de recherche.
					</p>
				</template>
			</Input>

			<div class="flex flex-col gap-2">
				<div class="flex items-center justify-between gap-2 px-4">
					<span class="text-sm text-muted">
						Contenu <span class="text-danger">*</span>
					</span>
					<InlineSelect
						v-model="mode"
						:options="modeOptions"
						scale="small"
					/>
				</div>

				<Input
					v-if="mode === 'write'"
					v-model="form.content"
					type="textarea"
					rich
					required
					placeholder="Rédigez en Markdown : titres, listes, liens, citations…"
					:actions="contentActions"
				/>

				<div
					v-else
					class="min-h-48 rounded-2xl border border-surface-border bg-page/40 p-4"
				>
					<div
						v-if="form.content.trim()"
						class="post-content -mx-2 md:-mx-4"
						v-html="renderedContent"
					/>
					<p v-else class="text-center text-muted">
						Rien à prévisualiser pour l'instant.
					</p>
				</div>
			</div>
		</Box>

		<Box>
			<h2 class="text-xl font-semibold font-title">
				Emplacement et ordre
			</h2>

			<FilterSelect
				id="blog-page-section"
				v-model="form.sectionId"
				label="Section"
				:options="sectionOptions"
				class="px-0!"
			/>

			<label
				class="flex items-start gap-3 rounded-xl border border-surface-border p-4"
			>
				<input v-model="form.isIndex" type="checkbox" class="mt-1" />
				<span class="flex flex-col gap-1">
					<span class="font-medium">Page d'index de la section</span>
					<span class="text-sm text-muted">
						À sa publication, son contenu s'affichera directement à
						<strong>{{
							getSectionUrl(form.sectionId, sections)
						}}</strong
						>. Une seule page d'index par section.
					</span>
				</span>
			</label>

			<Input
				:model-value="form.slug"
				label="Adresse (slug)"
				placeholder="premiers-pas-sur-ademyst"
				required
				:max-length="BLOG_LIMITS.slug"
				:validate="BLOG_SLUG_PATTERN"
				@update:model-value="onSlugInput"
			>
				<template #indications>
					<p class="break-all text-muted">
						Adresse de la page : <strong>{{ pageUrl }}</strong>
					</p>
					<p v-if="!slugIsValid && form.slug" class="text-danger">
						Utilisez uniquement des minuscules, des chiffres et des
						tirets.
					</p>
					<button
						v-if="!slugFollowsTitle && form.title"
						type="button"
						class="w-fit text-primary hover:underline"
						@click="resetSlug"
					>
						Générer depuis le titre
					</button>
				</template>
			</Input>

			<Input
				v-model="form.sortOrder"
				type="number"
				label="Ordre d'affichage"
			>
				<template #indications>
					<p class="text-muted">
						Avec 0, les pages les plus récentes passent en premier.
						Un nombre plus petit place la page plus haut dans la
						liste.
					</p>
				</template>
			</Input>
		</Box>

		<Box layout="horizontal" scale="sm" class="flex-wrap items-center">
			<Button
				:label="isPublished ? 'Enregistrer' : 'Publier'"
				:disabled="saving || !canPublish"
				:handler="saveAndPublish"
			/>
			<Button
				:label="
					isPublished
						? 'Repasser en brouillon'
						: 'Enregistrer le brouillon'
				"
				variant="secondary"
				:disabled="saving || !canSaveDraft"
				:handler="saveAsDraft"
			/>
			<span v-if="dirty" class="text-sm text-muted">
				Modifications non enregistrées
			</span>
			<div class="grow" />
			<Button
				v-if="!isNew"
				label="Supprimer"
				:icon="TrashIcon"
				variant="danger"
				size="small"
				:handler="() => (confirmingDelete = true)"
			/>
		</Box>
	</section>

	<Dialog
		v-if="confirmingDelete"
		title="Supprimer cette page ?"
		:description="`« ${form.title} » sera définitivement supprimée. Cette action est irréversible.`"
		:actions="[
			{ label: 'Annuler', variant: 'secondary', handler: () => {} },
			{ label: 'Supprimer', variant: 'danger', handler: remove },
		]"
		@close="confirmingDelete = false"
	/>

	<Dialog
		v-if="pendingRoute"
		title="Quitter sans enregistrer ?"
		description="Vos modifications n'ont pas été enregistrées et seront perdues."
		:actions="[
			{ label: 'Rester', variant: 'secondary', handler: () => {} },
			{ label: 'Quitter', variant: 'danger', handler: leaveAnyway },
		]"
		@close="pendingRoute = null"
	/>
</template>
