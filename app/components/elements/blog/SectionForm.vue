<script setup lang="ts">
import { TrashIcon } from "@heroicons/vue/24/outline";
import { onBeforeRouteLeave } from "vue-router";

import { BLOG_LIMITS, BLOG_SLUG_PATTERN } from "~~/shared/consts/blog";
import type { BlogSection } from "~~/shared/models/blog";
import { slugifyBlogTitle } from "~~/shared/utils/blog";

import {
	getBlogErrorMessage,
	getRootSlug,
	getSectionDescendantIds,
	getSectionOptions,
	getSectionUrl,
} from "~/utils/blog";

import Box from "~/components/base/Box.vue";
import FilterSelect from "~/components/forms/FilterSelect.vue";
import Info from "~/components/banners/Info.vue";
import Warning from "~/components/banners/Warning.vue";
import Button from "~/components/Button.vue";
import Dialog from "~/components/Dialog.vue";
import EmptyData from "~/components/layout/EmptyData.vue";
import Input from "~/components/Input.vue";

const props = defineProps<{
	/** Absent : création d'une nouvelle section. */
	sectionId?: string;
	/** Section parente présélectionnée à la création. */
	initialParentId?: string;
}>();

const { $api } = useNuxtApp();

const { data: editor, refresh: refreshEditor } = await useBlogEditorData();
const sections = computed(() => editor.value?.sections ?? []);
const pages = computed(() => editor.value?.pages ?? []);

const isNew = !props.sectionId;
const existing = computed(
	() =>
		sections.value.find((section) => section.id === props.sectionId) ??
		null,
);
const notFound = computed(() => !isNew && !existing.value);
const isRoot = computed(
	() => !!existing.value && existing.value.parentId === null,
);

/* -------------------------------------------------------------------------- */
/*  État du formulaire                                                        */
/* -------------------------------------------------------------------------- */

const defaultParentId = () => {
	if (
		props.initialParentId &&
		sections.value.some((section) => section.id === props.initialParentId)
	) {
		return props.initialParentId;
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
	title: existing.value?.title ?? "",
	slug: existing.value?.slug ?? "",
	description: existing.value?.description ?? "",
	parentId: existing.value
		? (existing.value.parentId ?? "")
		: defaultParentId(),
	sortOrder: existing.value?.sortOrder ?? 0,
});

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

// Une section ne peut pas être déplacée dans elle-même ni dans ses descendantes.
const parentOptions = computed(() =>
	getSectionOptions(
		sections.value,
		props.sectionId
			? getSectionDescendantIds(props.sectionId, sections.value)
			: new Set(),
	),
);

const parentUrl = computed(() =>
	form.parentId ? getSectionUrl(form.parentId, sections.value) : "",
);

const sectionUrl = computed(() =>
	isRoot.value ? `/${form.slug}` : `${parentUrl.value}/${form.slug || "…"}`,
);

const rootSlug = computed(() => {
	if (isRoot.value) return form.slug;

	return getRootSlug(form.parentId, sections.value);
});

const backUrl = computed(() => `/blog/editor?root=${rootSlug.value}`);

const slugIsValid = computed(() => BLOG_SLUG_PATTERN.test(form.slug));

const canSave = computed(
	() =>
		form.title.trim().length > 0 &&
		slugIsValid.value &&
		(isRoot.value || form.parentId !== "") &&
		form.description.length <= BLOG_LIMITS.description,
);

const contents = computed(() => {
	if (!props.sectionId) return { pages: 0, sections: 0 };

	return {
		pages: pages.value.filter((page) => page.sectionId === props.sectionId)
			.length,
		sections: sections.value.filter(
			(section) => section.parentId === props.sectionId,
		).length,
	};
});

const isEmpty = computed(
	() => contents.value.pages === 0 && contents.value.sections === 0,
);

/* -------------------------------------------------------------------------- */
/*  Enregistrement                                                            */
/* -------------------------------------------------------------------------- */

const saving = ref(false);
const error = ref<string | null>(null);
const notice = ref<string | null>(null);
let leaving = false;

const save = async () => {
	error.value = null;
	notice.value = null;
	saving.value = true;

	const body = {
		parentId: isRoot.value ? null : form.parentId,
		slug: form.slug,
		title: form.title.trim(),
		description: form.description,
		sortOrder: Number(form.sortOrder) || 0,
	};

	try {
		if (props.sectionId) {
			await $api<{ section: BlogSection }>(
				`/blog/sections/${props.sectionId}`,
				{ method: "PUT", body },
			);

			baseline.value = snapshot();
			await refreshEditor();
			notice.value = "Section enregistrée.";
		} else {
			await $api<{ section: BlogSection }>("/blog/sections", {
				method: "POST",
				body,
			});

			baseline.value = snapshot();
			await refreshEditor();
			leaving = true;
			await navigateTo(backUrl.value);
		}
	} catch (err) {
		error.value = getBlogErrorMessage(
			err,
			"Impossible d'enregistrer la section. Réessayez dans un instant.",
		);
	} finally {
		saving.value = false;
	}
};

/* -------------------------------------------------------------------------- */
/*  Suppression                                                               */
/* -------------------------------------------------------------------------- */

const confirmingDelete = ref(false);

const remove = async () => {
	error.value = null;

	try {
		await $api(`/blog/sections/${props.sectionId}`, { method: "DELETE" });
		await refreshEditor();
		leaving = true;
		await navigateTo(backUrl.value);
	} catch (err) {
		error.value = getBlogErrorMessage(
			err,
			"Impossible de supprimer la section. Réessayez dans un instant.",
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
			{{ isNew ? "Nouvelle section" : "Modifier la section" }}
		</h1>
	</Teleport>

	<div v-if="notFound" class="flex flex-col items-center gap-4 py-8">
		<EmptyData
			title="Section introuvable"
			message="Cette section n'existe plus : elle a peut-être été supprimée."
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
		</div>

		<Warning v-if="error" title="Action impossible">
			{{ error }}
		</Warning>
		<Info v-else-if="notice" :title="notice" />

		<Info v-if="isRoot" title="Section racine">
			Son adresse est fixe : elle correspond à une rubrique du site. Vous
			pouvez en modifier le titre et la description.
		</Info>

		<Box>
			<Input
				v-model="form.title"
				label="Titre"
				placeholder="Ex. Compte et sécurité"
				required
				:max-length="BLOG_LIMITS.title"
			/>

			<Input
				v-model="form.description"
				type="textarea"
				label="Description"
				placeholder="Une phrase qui explique ce que l'on trouve ici."
				:max-length="BLOG_LIMITS.description"
			>
				<template #indications>
					<p class="text-muted">
						Affichée sous le titre de la section et dans la liste de
						ses parents.
					</p>
				</template>
			</Input>
		</Box>

		<Box>
			<h2 class="text-xl font-semibold font-title">
				Emplacement et ordre
			</h2>

			<FilterSelect
				v-if="!isRoot"
				id="blog-section-parent"
				v-model="form.parentId"
				label="Section parente"
				:options="parentOptions"
				class="px-0!"
			/>

			<Input
				:model-value="form.slug"
				label="Adresse (slug)"
				placeholder="compte-et-securite"
				required
				:disabled="isRoot"
				:max-length="BLOG_LIMITS.slug"
				:validate="BLOG_SLUG_PATTERN"
				@update:model-value="onSlugInput"
			>
				<template #indications>
					<p class="break-all text-muted">
						Adresse de la section :
						<strong>{{ sectionUrl }}</strong>
					</p>
					<p v-if="!slugIsValid && form.slug" class="text-danger">
						Utilisez uniquement des minuscules, des chiffres et des
						tirets.
					</p>
					<button
						v-if="!isRoot && !slugFollowsTitle && form.title"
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
						Les sections s'affichent par ordre croissant, puis par
						ordre alphabétique.
					</p>
				</template>
			</Input>
		</Box>

		<Box layout="horizontal" scale="sm" class="flex-wrap items-center">
			<Button
				label="Enregistrer"
				:disabled="saving || !canSave"
				:handler="save"
			/>
			<span v-if="dirty" class="text-sm text-muted">
				Modifications non enregistrées
			</span>
			<div class="grow" />
			<Button
				v-if="!isNew && !isRoot"
				label="Supprimer"
				:icon="TrashIcon"
				variant="danger"
				size="small"
				:disabled="!isEmpty"
				:handler="() => (confirmingDelete = true)"
			/>
		</Box>

		<p v-if="!isNew && !isRoot && !isEmpty" class="px-8 text-sm text-muted">
			Pour supprimer cette section, déplacez ou supprimez d'abord son
			contenu ({{ contents.pages }}
			{{ contents.pages > 1 ? "pages" : "page" }},
			{{ contents.sections }}
			{{ contents.sections > 1 ? "sous-sections" : "sous-section" }}).
		</p>
	</section>

	<Dialog
		v-if="confirmingDelete"
		title="Supprimer cette section ?"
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
