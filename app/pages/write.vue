<script setup lang="ts">
import {
	AdjustmentsHorizontalIcon,
	ArrowsPointingOutIcon,
	LinkIcon,
	PhotoIcon,
	XMarkIcon,
	HandThumbUpIcon,
} from "@heroicons/vue/24/outline";

import type { Attachment } from "~~/shared/models/drive";
import type { Post } from "~~/shared/models/interactions";
import { VISIBILITY_OPTIONS } from "~~/shared/consts/labels";
import {
	ATTACHMENT_MAX_FILE_SIZE,
	ATTACHMENT_RULES,
} from "~~/shared/consts/specs";
import {
	getLinkInfo,
	getRemainingSlots,
	groupAttachments,
} from "~~/shared/utils/attachments";
import { getPostSpecs } from "~~/shared/utils/interactions";

import AttachmentBanner from "~/components/elements/posts/AttachmentBanner.vue";
import Media from "~/components/elements/posts/Media.vue";
import PostBox from "~/components/elements/posts/Post.vue";
import SocialIcon from "~/components/elements/profile/SocialIcon.vue";

import InfoBox from "~/components/banners/Info.vue";
import WarningBox from "~/components/banners/Warning.vue";

import Popup from "~/components/base/Popup.vue";
import Box from "~/components/base/Box.vue";

import Section from "~/components/page/Section.vue";

/* -------------------------------------------------------------------------- */
/*  Constantes                                                                */
/* -------------------------------------------------------------------------- */

type Visibility = Post["visibility"];
type EditableFlag = "NFE" | "AI" | "joke" | "suicide";

const EDITABLE_FLAGS: { key: EditableFlag; label: string; hint: string }[] = [
	{
		key: "NFE",
		label: "Contenu sensible",
		hint: "Masqué par défaut derrière un avertissement.",
	},
	{
		key: "AI",
		label: "Généré par IA",
		hint: "Le texte ou les images ont été produits par une IA.",
	},
	{
		key: "joke",
		label: "Humoristique",
		hint: "Évite que le message soit pris au premier degré.",
	},
	{
		key: "suicide",
		label: "Suicide ou auto-mutilation",
		hint: "Affiche des ressources d'aide avec la publication.",
	},
];

const VISIBILITY_DESCRIPTIONS: Record<Visibility, string> = {
	outside:
		"Visible par tout le monde sauf vos abonnés. Idéal pour tester votre contenu hors de votre public habituel.",
	everyone:
		"Visible par tout le monde, même sans compte. Seuls les membres Ademyst peuvent réagir.",
	followers: "Visible uniquement par vos abonnés.",
	friends: "Visible uniquement par vos amis.",
	me: "Visible uniquement par vous.",
};

/* -------------------------------------------------------------------------- */
/*  Page, session et navigation                                               */
/* -------------------------------------------------------------------------- */

const { $api } = useNuxtApp();
const { session, refresh } = useAuthSession();
await refresh();

if (!session.value) {
	navigateTo("/auth/login");
}

const route = useRoute();
const { quote: quotePostId, edit: editPostId } = route.query as {
	quote?: string;
	edit?: string;
};

const isEditing = !!editPostId;
const tab = ref<Tab>("write");
const error = ref<string | null>(null);

/* -------------------------------------------------------------------------- */
/*  Publication en cours de rédaction                                         */
/* -------------------------------------------------------------------------- */

const specs = computed(() => getPostSpecs(session.value!.profile.level));
const limit = computed(() => specs.value.max_length);

const preparingPost = ref<Post>(
	(() => {
		const _post = emptyPost();
		_post.profile = session.value!.profile;
		return _post;
	})(),
);

const isInLimit = computed(
	() => preparingPost.value.content.length <= limit.value,
);

const visibilityIconOptions = VISIBILITY_OPTIONS.map(({ value, icon }) => ({
	value,
	icon,
}));
const visibilityFullOptions = VISIBILITY_OPTIONS.map(
	({ value, icon, label }) => ({ value, icon, label }),
);
const visibilityLabel = computed(
	() =>
		VISIBILITY_OPTIONS.find(
			(option) => option.value === preparingPost.value.visibility,
		)?.label || "Visibilité inconnue",
);

const activeFlagsCount = computed(
	() =>
		EDITABLE_FLAGS.filter(({ key }) => preparingPost.value.flags[key])
			.length,
);

/* -------------------------------------------------------------------------- */
/*  Mode édition : chargement de la publication existante                     */
/* -------------------------------------------------------------------------- */

const loadPostToEdit = async (id: string) => {
	try {
		const response: any = await $api(`/posts/${id}`);

		if (!response.data) {
			error.value = "Publication introuvable.";
			return;
		}

		if (response.data.profile?.id !== session.value?.profile?.id) {
			await navigateTo("/discover");
			return;
		}

		preparingPost.value = response.data;
	} catch (e: any) {
		error.value =
			e.message || "Erreur lors de la récupération de la publication.";
	}
};

if (editPostId) loadPostToEdit(editPostId);

const loadPostToQuote = async (id: string) => {
	try {
		const response: any = await $api(`/posts/${id}`);

		if (!response.data) {
			error.value = "Publication introuvable.";
			return;
		}

		preparingPost.value.quoteId = response.data.id;
	} catch (e: any) {
		error.value =
			e.message || "Erreur lors de la récupération de la publication.";
	}
};

if (quotePostId) loadPostToQuote(quotePostId);

/* -------------------------------------------------------------------------- */
/*  Pièces jointes                                                            */
/* -------------------------------------------------------------------------- */

const {
	error: attachmentsError,
	uploadAttachment,
	createExternalAttachment,
	updateAttachment,
	deleteAttachment,
	attachToPost,
} = useAttachments();

const uploads = ref<Attachment[]>([]); // envois en cours (squelettes)
const createdPostId = ref<string | null>(null); // post créé dont le rattachement a échoué
let published = false;
const removedAttachmentIds = ref<string[]>([]); // à supprimer à la publication (édition)

const groups = computed(() =>
	groupAttachments(preparingPost.value.attachments),
);

const remaining = computed(() =>
	getRemainingSlots(
		[...preparingPost.value.attachments, ...uploads.value],
		specs.value,
	),
);

const mediaCount = computed(
	() => groups.value.media.length + uploads.value.length,
);

const hasAttachments = computed(
	() => preparingPost.value.attachments.length + uploads.value.length > 0,
);

// État de l'interface
const showLinkForm = ref(false);
const showOptions = ref(false);
const showInfos = ref(false);
const editingAltId = ref<string | null>(null);
const editingTitleId = ref<string | null>(null);
const linkPayload = ref("");
const linkTitlePayload = ref("");
const mediaInput = ref<HTMLInputElement | null>(null);

const acceptedMimeTypes = ATTACHMENT_RULES.image.mimeTypes.join(",");

const createPlaceholder = (type: Attachment["type"]): Attachment => ({
	id: `pending-${Date.now()}-${uploads.value.length}`,
	authorId: session.value!.profile.id,
	postId: null,
	type,
	ratio: "1:1",
	title: null,
	altText: null,
	link: "",
	linkType: null,
	visibility: "me",
	createdAt: new Date(),
});

const pickMedia = () => mediaInput.value?.click();

const onMediaPicked = (event: Event) => {
	const input = event.target as HTMLInputElement;
	const file = input.files?.[0] ?? null;
	input.value = ""; // permet de rechoisir le même fichier
	addMedia(file);
};

const addMedia = async (file: File | null) => {
	if (!file) return;

	error.value = null;

	if (!ATTACHMENT_RULES.image.mimeTypes.includes(file.type)) {
		error.value =
			"Ce format d'image n'est pas pris en charge (PNG, JPEG, WEBP ou AVIF).";
		return;
	}

	if (file.size > ATTACHMENT_MAX_FILE_SIZE) {
		error.value = `Cette image dépasse la taille maximale de ${formatBytes(ATTACHMENT_MAX_FILE_SIZE)}.`;
		return;
	}

	const placeholder = createPlaceholder("image");
	uploads.value.push(placeholder);

	const attachment = await uploadAttachment(file, file.name);

	uploads.value = uploads.value.filter((item) => item.id !== placeholder.id);

	if (attachment) {
		preparingPost.value.attachments.push(attachment);
	} else {
		error.value = attachmentsError.value;
	}
};

const addLink = async () => {
	const link = linkPayload.value.trim();
	if (!link) return;

	error.value = null;

	const attachment = await createExternalAttachment(
		"link",
		link,
		linkTitlePayload.value.trim() || undefined,
	);

	if (attachment) {
		preparingPost.value.attachments.push(attachment);
		linkPayload.value = "";
		linkTitlePayload.value = "";
		showLinkForm.value = false;
	} else {
		error.value = attachmentsError.value;
	}
};

const removeAttachment = async (attachment: Attachment) => {
	preparingPost.value.attachments = preparingPost.value.attachments.filter(
		(item) => item.id !== attachment.id,
	);

	if (attachment.postId) {
		// Déjà publié : on ne supprime qu'à la validation de la modification
		removedAttachmentIds.value.push(attachment.id);
	} else {
		await deleteAttachment(attachment.id);
	}
};

const setAltText = (attachment: Attachment, value: unknown) => {
	attachment.altText = typeof value === "string" ? value : null;
};

const setTitle = (attachment: Attachment, value: unknown) => {
	attachment.title = typeof value === "string" ? value : null;
};

const saveTitle = async (attachment: Attachment) => {
	editingTitleId.value = null;

	const saved = await updateAttachment(
		attachment.id,
		attachment.title ?? "",
		attachment.altText ?? "",
	);
	if (!saved) error.value = attachmentsError.value;
};

const saveAltText = async (attachment: Attachment) => {
	editingAltId.value = null;

	const saved = await updateAttachment(
		attachment.id,
		attachment.title ?? "",
		attachment.altText ?? "",
	);
	if (!saved) error.value = attachmentsError.value;
};

// Supprime les pièces jointes retirées puis rattache les nouvelles (orphelines) à la publication.
const syncAttachments = async (postId: string) => {
	for (const id of removedAttachmentIds.value) {
		await deleteAttachment(id);
	}
	removedAttachmentIds.value = [];

	const pendingIds = preparingPost.value.attachments
		.filter((attachment) => !attachment.postId)
		.map((attachment) => attachment.id);

	if (pendingIds.length === 0) return;

	const attached = await attachToPost(postId, pendingIds);

	if (!attached) {
		throw new Error(
			attachmentsError.value ||
				"Erreur lors de l'ajout des pièces jointes.",
		);
	}
};

onBeforeRouteLeave(() => {
	if (published) return;

	preparingPost.value.attachments
		.filter((attachment) => !attachment.postId)
		.forEach((attachment) => void deleteAttachment(attachment.id));
});

/* -------------------------------------------------------------------------- */
/*  Publication                                                               */
/* -------------------------------------------------------------------------- */

const isGood = computed(
	() =>
		preparingPost.value.content.length > 0 &&
		isInLimit.value &&
		uploads.value.length === 0,
);

const handlePublish = async () => {
	if (!isGood.value) return;

	error.value = null;

	try {
		let postId = editPostId ?? createdPostId.value;

		if (editPostId) {
			await $api(`/posts/${editPostId}/edit`, {
				method: "PUT",
				body: {
					...preparingPost.value,
					quoteId: undefined, // ne peut pas être modifié
				},
			});
		} else if (!postId) {
			// Si le rattachement échoue, un nouvel essai ne recrée pas le post.
			const response = await $api<{ data: Post }>("/posts/new", {
				method: "POST",
				body: preparingPost.value,
			});
			postId = response.data.id;
			createdPostId.value = postId;
		}

		if (postId) await syncAttachments(postId);

		published = true;
		await navigateTo("/discover");
	} catch (e: any) {
		error.value =
			e.message ||
			(isEditing
				? "Erreur lors de la mise à jour de la publication."
				: "Erreur lors de la création de la publication.");
	}
};

type Tab = "write" | "visibility" | "preview";

const PAGE_TITLE = "Écrire une publication | Ademyst";
const PAGE_DESCRIPTION =
	"Exprimez-vous et partagez vos idées avec la communauté Ademyst en postant une publication.";

const TABS: { label: string; value: Tab }[] = [
	{ label: "Écrire", value: "write" },
	{ label: "Visibilité", value: "visibility" },
	{ label: "Aperçu", value: "preview" },
];

definePageMeta({
	title: PAGE_TITLE,
	description: PAGE_DESCRIPTION,
	middleware: ["auth"],
});

useHead({
	title: PAGE_TITLE,
	meta: [
		{ name: "description", content: PAGE_DESCRIPTION },
		{ name: "keywords", content: "Ademyst, Discover" },
		{ name: "author", content: "EjNalo" },
		{ name: "viewport", content: "width=device-width, initial-scale=1.0" },
	],
});

usePage({
	title: "Écrire une publication",
	actions: [
		{
			label: "Bonnes pratiques",
			icon: HandThumbUpIcon,
			onClick: () => {
				showInfos.value = true;
			},
		},
	],
	tabbar: {
		tabs: TABS,
		modelValue: tab,
		onUpdate: (value: string) => {
			tab.value = value as Tab;
		},
	},
});
</script>
<template>
	<!-- ================================================================ -->
	<!--  Écrire                                                          -->
	<!-- ================================================================ -->
	<Section v-if="tab === 'write'">
		<!-- Texte -->
		<Input
			v-model="preparingPost.content"
			type="textarea"
			placeholder="Exprimez-vous..."
			class="h-72 sm:h-96"
			minlength="1"
			:maxlength="limit"
			rich
			required
			:actions="[
				{
					label: 'Agrandir',
					icon: ArrowsPointingOutIcon,
					handler: () => {
						// Agrandir le textarea
					},
				},
			]"
		/>

		<!-- Pièces jointes (uniquement s'il y en a) -->
		<div v-if="hasAttachments" class="flex flex-col gap-3">
			<!-- Images -->
			<div v-if="mediaCount" class="flex flex-col gap-2">
				<p class="text-sm text-muted">
					Images · {{ mediaCount }} / {{ specs.max_images }}
				</p>
				<div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
					<div
						v-for="media in groups.media"
						:key="media.id"
						class="flex flex-col gap-1"
					>
						<Media
							:data="media"
							preview
							@remove="removeAttachment(media)"
						/>

						<Input
							v-if="editingTitleId === media.id"
							:model-value="media.title ?? ''"
							size="small"
							placeholder="Titre du fichier..."
							@update:model-value="setTitle(media, $event)"
							@enter="saveTitle(media)"
							@blur="saveTitle(media)"
						/>
						<button
							v-else
							type="button"
							class="text-xs text-left truncate text-muted hover:underline"
							@click="editingTitleId = media.id"
						>
							{{ media.title || "+ Ajouter un titre" }}
						</button>
						<Input
							v-if="editingAltId === media.id"
							:model-value="media.altText ?? ''"
							size="small"
							placeholder="Décrivez l'image..."
							@update:model-value="setAltText(media, $event)"
							@enter="saveAltText(media)"
							@blur="saveAltText(media)"
						/>
						<button
							v-else
							type="button"
							class="text-xs text-left truncate text-muted hover:underline"
							@click="editingAltId = media.id"
						>
							{{ media.altText || "+ Ajouter une description" }}
						</button>
					</div>

					<Media
						v-for="upload in uploads"
						:key="upload.id"
						:data="upload"
						loading
						preview
					/>
				</div>
			</div>

			<!-- Liens -->
			<ul v-if="groups.links.length" class="flex flex-col gap-2">
				<li
					v-for="link in groups.links"
					:key="link.id"
					class="flex items-center gap-3 rounded-xl border border-surface-border px-3 py-2"
				>
					<SocialIcon
						:icon="link.linkType ?? getLinkInfo(link.link).hostname"
						class="w-5 h-5 shrink-0"
					/>
					<div class="min-w-0 grow">
						<Input
							v-if="editingTitleId === link.id"
							:model-value="link.title ?? ''"
							size="small"
							placeholder="Titre du lien..."
							@update:model-value="setTitle(link, $event)"
							@enter="saveTitle(link)"
							@blur="saveTitle(link)"
						/>
						<button
							v-else
							type="button"
							class="block max-w-full truncate text-left font-medium hover:underline"
							@click="editingTitleId = link.id"
						>
							{{ link.title || getLinkInfo(link.link).title }}
						</button>
						<p class="truncate text-xs text-surface-text-muted">
							{{ link.link }}
						</p>
					</div>
					<button
						type="button"
						aria-label="Retirer le lien"
						class="text-surface-text-muted hover:text-danger"
						@click="removeAttachment(link)"
					>
						<XMarkIcon class="h-5 w-5" />
					</button>
				</li>
			</ul>

			<!-- Autres pièces jointes -->
			<AttachmentBanner
				v-for="other in groups.others"
				:key="other.id"
				:data="other"
				preview
				@remove="removeAttachment(other)"
			/>
		</div>

		<!-- Ajout d'un lien (déplié à la demande) -->
		<div
			v-if="showLinkForm && remaining.link > 0"
			class="flex gap-2 items-end max-sm:flex-col max-sm:items-stretch"
		>
			<Input
				v-model="linkPayload"
				label="URL du lien"
				placeholder="https://"
				class="sm:grow"
				@enter="addLink"
			/>
			<Input
				v-model="linkTitlePayload"
				label="Titre (optionnel)"
				placeholder="Titre du lien"
				class="sm:grow"
				@enter="addLink"
			/>
			<Button label="Ajouter" :handler="addLink" class="h-fit" />
		</div>

		<!-- Options de contenu (dépliées à la demande) -->
		<div
			v-if="showOptions"
			class="flex flex-col gap-3 rounded-xl border border-surface-border p-4"
		>
			<h2 class="font-semibold font-title">Options de contenu</h2>
			<label
				v-for="flag in EDITABLE_FLAGS"
				:key="flag.key"
				class="flex items-start gap-3 cursor-pointer"
			>
				<Input
					type="checkbox"
					v-model="preparingPost.flags[flag.key]"
				/>
				<span class="flex flex-col">
					<span class="font-medium">{{ flag.label }}</span>
					<span class="text-sm text-muted">{{ flag.hint }}</span>
				</span>
			</label>
		</div>

		<WarningBox v-if="error" title="Une erreur est survenue">
			{{ error }}
		</WarningBox>

		<!-- Barre d'actions -->
		<div class="flex items-center gap-1">
			<input
				ref="mediaInput"
				type="file"
				class="hidden"
				:accept="acceptedMimeTypes"
				@change="onMediaPicked"
			/>

			<Button
				:icon="PhotoIcon"
				variant="white"
				:disabled="remaining.image <= 0"
				:title="
					remaining.image > 0
						? `Ajouter une image (max ${formatBytes(ATTACHMENT_MAX_FILE_SIZE)})`
						: 'Limite d\'images atteinte'
				"
				:handler="pickMedia"
			/>

			<Button
				:icon="LinkIcon"
				variant="white"
				:disabled="remaining.link <= 0"
				:title="
					remaining.link > 0
						? 'Ajouter un lien'
						: 'Limite de liens atteinte'
				"
				:handler="() => (showLinkForm = !showLinkForm)"
			/>

			<Button
				:icon="AdjustmentsHorizontalIcon"
				variant="white"
				title="Options de contenu"
				:handler="() => (showOptions = !showOptions)"
			/>

			<p
				class="ml-auto mr-3 text-sm tabular-nums"
				:class="isInLimit ? 'text-muted' : 'text-danger'"
			>
				{{ preparingPost.content.length }} / {{ limit }}
			</p>
		</div>

		<!-- Visibilité -->
		<div class="flex flex-col items-start gap-1">
			<InlineSelect
				label="Visibilité"
				v-model="preparingPost.visibility"
				:options="visibilityFullOptions"
				class="max-md:hidden"
			/>
			<InlineSelect
				label="Visibilité"
				v-model="preparingPost.visibility"
				:options="visibilityIconOptions"
				class="md:hidden"
			/>
			<p class="text-sm text-muted">
				{{ VISIBILITY_DESCRIPTIONS[preparingPost.visibility] }}
			</p>
		</div>

		<!-- Mise en avant -->
		<div class="flex flex-col gap-1">
			<Input
				type="checkbox"
				v-if="(session?.profile?.level ?? 0) >= 3"
				v-model="preparingPost.curated"
				label="Mettre en avant cette publication"
			/>
			<p v-else class="text-sm text-muted">
				Cette publication ne peut pas être mise en avant.
			</p>
		</div>

		<Button
			:label="isEditing ? 'Enregistrer' : 'Publier'"
			variant="primary"
			:disabled="!isGood"
			:handler="handlePublish"
		/>
	</Section>

	<Section v-else-if="tab === 'visibility'">
		<div class="flex flex-col gap-4">
			<h2 class="text-2xl font-bold font-title">
				Visibilité de la publication
			</h2>
			<p class="text-sm text-muted">
				Choisissez qui pourra voir votre publication. Vous pourrez
				changer d'avis dans le futur.
			</p>

			<!-- Visibilité -->
			<div class="flex flex-col gap-1">
				<InlineSelect
					label="Visibilité"
					v-model="preparingPost.visibility"
					:options="visibilityFullOptions"
					class="max-md:hidden"
				/>
				<InlineSelect
					label="Visibilité"
					v-model="preparingPost.visibility"
					:options="visibilityIconOptions"
					class="md:hidden"
				/>
			</div>

			<InfoBox :title="`Visibilité: ${visibilityLabel}`">
				{{ VISIBILITY_DESCRIPTIONS[preparingPost.visibility] }}
				Vous pourrez la modifier dans le futur.
			</InfoBox>
		</div>

		<div class="flex flex-col gap-4">
			<h2 class="text-2xl font-bold font-title">
				Mettre en avant la publication
			</h2>

			<!-- Mise en avant -->
			<div class="flex flex-col gap-1">
				<Input
					type="checkbox"
					v-if="(session?.profile?.level ?? 0) >= 3"
					v-model="preparingPost.curated"
					label="Mettre en avant cette publication"
				/>
				<p v-else class="text-sm text-muted">
					Cette publication ne peut pas être mise en avant.
				</p>
			</div>

			<h3 class="text-lg font-semibold font-title">
				Espaces où votre publication sera affichée
			</h3>
			<template v-if="preparingPost.curated">
				<ul class="list-disc list-inside">
					<li>Réponses aux publications</li>
					<li>Résultats de recherche et page de hashtag</li>
					<li>Classement Hits</li>
					<li>Feeds Discover (Suggestions, Abonnements)</li>
					<li>Votre page de profil</li>
					<li>Moteurs de recherche*</li>
				</ul>
				<p class="text-sm text-muted">
					*L'indexation par les moteurs de recherche ne présente pas
					de garantie. Si elle est référencée et que vous souhaitez la
					déréférencer, vous devrez contacter directement les moteurs
					de recherche ou l'équipe Ademyst.
				</p>
			</template>
			<template v-else>
				<ul class="list-disc list-inside">
					<li>Réponses aux publications</li>
					<li>Résultats de recherche et page de hashtag</li>
					<li>Classement Hits</li>
					<li class="line-through opacity-50">
						Feeds Discover (Suggestions, Abonnements)
					</li>
					<li class="line-through opacity-50">
						Votre page de profil
					</li>
					<li class="line-through opacity-50">
						Moteurs de recherche*
					</li>
				</ul>
			</template>
		</div>
	</Section>

	<!-- ================================================================ -->
	<!--  Aperçu                                                          -->
	<!-- ================================================================ -->
	<Section v-else>
		<PostBox :data="preparingPost" disabled />

		<WarningBox v-if="error" title="Une erreur est survenue">
			{{ error }}
		</WarningBox>

		<div class="flex justify-center gap-2">
			<Button
				label="Retour"
				variant="white"
				:handler="() => (tab = 'write')"
			/>
			<Button
				:label="isEditing ? 'Enregistrer' : 'Publier'"
				variant="primary"
				:disabled="!isGood"
				:handler="handlePublish"
			/>
		</div>
	</Section>

	<Popup v-if="showInfos">
		<Box class="w-full sm:w-lg">
			<h2 class="text-xl font-semibold">Bonnes pratiques</h2>
			<p>
				Conseils pour être mis en avant dans les suggestions Discover.
			</p>
			<section>
				<h3>Confirmez votre compte</h3>
				<p>
					Les comptes dont l'adresse e-mail n'est pas confirmée
					n'apparaissent pas dans les suggestions Discover. Vérifiez
					votre boîte de réception pour confirmer votre compte.
				</p>
			</section>
			<section>
				<h3>Créez du contenu qualitatif et pertinent</h3>
				<p>
					Écrivez au moins 500 caractères et joignez des liens utiles
					: un lien double le score par rapport à aucun, trois le
					quadruplent. Ajoutez des hashtags pertinents pour que les
					utilisateurs puissent trouver votre publication.
				</p>
			</section>
			<section>
				<h3>Soyez authentique et légitime</h3>
				<p>
					Les contenus IA, sensibles ou trompeurs sont exclus des
					suggestions Discover. Ceux qui font l'objet de trop de
					signalements ont une mise en avant réduite en attendant le
					traitement de chacun.
				</p>
			</section>
			<section>
				<h3>Visez de l'engagement dès la publication</h3>
				<p>
					Une publication sans aucune réaction "J'aime" est
					automatiquement classée parmi les dernières dans les
					suggestions Discover, car ce facteur peut annuler les
					autres. Réagissez "J'aime" à votre publication s'il le faut.
				</p>
			</section>
			<Button
				label="Fermer"
				variant="link"
				:handler="() => (showInfos = false)"
			/>
		</Box>
	</Popup>
</template>
