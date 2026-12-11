<script setup lang="ts">
import { convertToLitteralDuration } from "~/utils/date";

import { groupAttachments } from "~~/shared/utils/attachments";

import type { Post } from "~~/shared/models/interactions";
import PostCard from "./PostCard.vue";

import {
	ArrowPathRoundedSquareIcon,
	BookmarkIcon,
	ChartBarIcon,
	ChatBubbleLeftRightIcon,
	ChatBubbleOvalLeftEllipsisIcon,
	ClipboardDocumentIcon,
	FlagIcon,
	HeartIcon,
	PaperAirplaneIcon,
	PencilIcon,
	ScaleIcon,
	TrashIcon,
	EyeSlashIcon,
} from "@heroicons/vue/24/outline";
import {
	EllipsisVerticalIcon,
	HeartIcon as HeartSolidIcon,
	SparklesIcon,
	ExclamationTriangleIcon,
} from "@heroicons/vue/24/solid";

import Box from "../../base/Box.vue";
import Popup from "../../base/Popup.vue";
import Warning from "../../banners/Warning.vue";

import FlagLabel from "./labels/FlagLabel.vue";
import AttachmentBanner from "./AttachmentBanner.vue";
import Media from "./Media.vue";
import ProfileRow from "../profile/ProfileRow.vue";

const props = withDefaults(
	defineProps<{
		data: Post;
		triggerPostVisit?: boolean;
		disabled?: boolean;
	}>(),
	{
		triggerPostVisit: false,
		disabled: false,
	},
);

const { $api } = useNuxtApp();

const { $md } = useNuxtApp();
const { session } = useAuthSession();

type PostWithQuotedPost = Post & { quotedPost?: Post | null };

const post = ref<PostWithQuotedPost>(props.data);

const { data: parentPost } = useAsyncData(
	"post-" + post.value.parentId,
	async () => {
		if (post.value.parentId) {
			const response = await $api<{ data: Post }>(
				"/posts/" + post.value.parentId,
			);
			return response.data;
		}
		return null;
	},
);

const quotedPostId = computed(() => {
	if (post.value.quotedPost) return null;
	if (post.value.quoteId) return post.value.quoteId;

	return (
		post.value.content.match(
			/https:\/\/[^/\s]+\/posts\/([a-f0-9]+)/,
		)?.[1] ?? null
	);
});

const { data: quotePost } = useAsyncData(
	computed(
		() =>
			`post-${post.value.id}-quote-${post.value.quotedPost?.id ?? quotedPostId.value ?? ""}`,
	),
	async () => {
		if (post.value.quotedPost) return post.value.quotedPost;

		if (quotedPostId.value) {
			const response = await $api<{ data: Post }>(
				"/posts/" + quotedPostId.value,
			);
			return response.data;
		}
		return null;
	},
);

watch(
	() => props.data,
	(newPost) => {
		post.value = newPost;
	},
);

const visited = ref(false);
const postElement = ref<InstanceType<typeof Box> | null>(null);
let observer: IntersectionObserver | null = null;

const sendPostVisit = async () => {
	await $api(`/posts/${post.value.id}/visit`, { method: "POST" });
};

onMounted(() => {
	if (!props.triggerPostVisit) return;

	const element = postElement.value?.$el as HTMLElement | undefined;
	if (!element) return;

	observer = new IntersectionObserver(
		async ([entry]) => {
			if (!entry?.isIntersecting || visited.value) return;

			visited.value = true;

			try {
				await sendPostVisit();

				setTimeout(
					() => {
						visited.value = false;
						post.value.stats.visits =
							(post.value.stats.visits || 0) + 1;
					},
					1000 * 60 * 5,
				); // 5 minutes
			} catch (err) {
				console.error(
					"Erreur lors de l'enregistrement de la visite:",
					err,
				);
				visited.value = false; // on autorise une nouvelle tentative
			}
		},
		{ threshold: 0.5 }, // au moins 50 % du post visible
	);

	observer.observe(element);
});

onBeforeUnmount(() => {
	observer?.disconnect();
});

const { likePost, unlikePost } = usePostInteractions();

const copyToClipboard = async () => {
	try {
		await navigator.clipboard.writeText(props.data.content);
	} catch (err) {
		console.error("Failed to copy text: ", err);
	}
};

const copyLinkToClipboard = async () => {
	try {
		await navigator.clipboard.writeText(
			`${window.location.origin}/posts/${props.data.id}`,
		);
	} catch (err) {
		console.error("Failed to copy text: ", err);
	}
};

const toggleLike = async () => {
	if (props.disabled) return;

	if (post.value.interaction.liked) {
		await unlikePost(post.value.id);
		post.value.interaction.liked = false;
		post.value.stats.reactions.like =
			(post.value.stats.reactions.like || 1) - 1;
	} else {
		await likePost(post.value.id);
		post.value.interaction.liked = true;
		post.value.stats.reactions.like =
			(post.value.stats.reactions.like || 0) + 1;
	}
};

const goToWrite = () => {
	if (props.disabled) return;

	navigateTo(`/write?quote=${post.value.id}`);
};

const actions = computed(() => {
	const actions: {
		label: string;
		description?: string;
		icon: any;
		danger?: boolean;
		handler: () => void;
	}[] = [];

	if (props.data.profile?.id == session.value?.profile?.id) {
		actions.push({
			label: "Supprimer la publication",
			description: "Cette action est irréversible.",
			icon: TrashIcon,
			danger: true,
			handler: () => {
				isDeleteMenuOpen.value = true;
			},
		});

		actions.push({
			label: "Modifier la publication",
			icon: PencilIcon,
			handler: () => {
				navigateTo("/write?edit=" + props.data.id);
			},
		});
	} else {
		actions.push({
			label: "Signaler la publication",
			icon: FlagIcon,
			danger: true,
			handler: () => {
				navigateTo("/posts/" + props.data.id + "/report");
			},
		});
	}

	actions.push({
		label: "Copier le contenu",
		icon: ClipboardDocumentIcon,
		handler: copyToClipboard,
	});

	actions.push({
		label: "Copier le lien",
		icon: PaperAirplaneIcon,
		handler: copyLinkToClipboard,
	});

	if (
		props.data.profile?.id == session.value?.profile?.id ||
		(session.value?.profile?.level ?? 0) > 6
	) {
		actions.push({
			label: "Statistiques de la publication",
			icon: ChartBarIcon,
			handler: () => {
				navigateTo("/posts/" + props.data.id + "/statistics");
			},
		});
	}

	if ((session.value?.profile?.level ?? 0) > 6) {
		actions.push({
			label: "Modérer la publication",
			icon: ScaleIcon,
			handler: () => {
				navigateTo("/posts/" + props.data.id + "/moderate");
			},
		});
	}

	return actions;
});

const isMenuOpen = ref(false);
const isDeleteMenuOpen = ref(false);
const isFriendOnlyPopupOpen = ref(false);
const isWarningDismissed = ref(false);

// Médias (images, vidéos, GIFs) sous le texte ; le reste en bannières sous le post
const attachments = computed(() => groupAttachments(post.value.attachments));

const medias = computed(() => [
	...attachments.value.media,
	...attachments.value.gifs,
]);

const banners = computed(() => [
	...attachments.value.links,
	...attachments.value.others,
]);

const rendered = computed(() => {
	return $md.render(props.data.content);
});
</script>
<template>
	<Box
		ref="postElement"
		:key="'post-' + post.id"
		:id="'post-' + post.id"
		class="shrink-0"
	>
		<div class="flex items-center gap-2">
			<ProfileRow :data="post.profile" />
			<div class="grow" />
			<div
				v-if="post.visibility === 'friends'"
				class="cursor-pointer flex items-center gap-1 bg-tertiary rounded-full px-3 py-2 text-sm text-white font-semibold"
				tabindex="0"
				@click="isFriendOnlyPopupOpen = true"
			>
				<HeartSolidIcon class="h-5 w-5" />
			</div>
			<span
				class="text-surface-text-muted"
				:class="post.updatedAt ? 'italic' : ''"
			>
				{{
					convertToLitteralDuration(
						new Date(),
						new Date(post.updatedAt || post.createdAt),
					)
				}}
			</span>
			<EllipsisVerticalIcon
				@click="isMenuOpen = !isMenuOpen"
				class="h-5 w-5 cursor-pointer"
			/>
		</div>
		<template v-if="post.flags.NFE && !isWarningDismissed">
			<div
				class="flex flex-col justify-center items-center gap-2 bg-warning/15 border border-warning rounded-xl text-center p-8 -mx-2 md:p-16"
			>
				<ExclamationTriangleIcon class="text-warning h-12 w-12" />
				<h2
					class="text-2xl text-warning font-semibold font-title md:max-w-96"
				>
					Contenu sensible
				</h2>
				<p class="text-sm md:max-w-96">
					Cette publication est susceptible de contenir du contenu
					inadapté à un public non averti. Vous pouvez choisir de la
					lire ou de l'ignorer.
				</p>
				<Button
					label="Afficher quand même"
					variant="warning"
					:handler="
						() => {
							isWarningDismissed = true;
						}
					"
				/>
			</div>
		</template>
		<template v-else>
			<div
				v-if="post.parentId"
				class="flex items-center gap-1 text-surface-text-muted -mb-2"
			>
				<ChatBubbleLeftRightIcon class="h-4 w-4" />
				<p class="text-sm">
					En réponse à
					<RouterLink
						:to="`/posts/${post.parentId}`"
						class="text-primary font-semibold hover:underline"
					>
						{{
							parentPost?.profile?.displayName ||
							`@${parentPost?.profile?.name}` ||
							"@ghost"
						}}
					</RouterLink>
				</p>
			</div>
			<div
				v-if="post.flags.AI"
				class="flex items-center gap-2 text-surface-text-muted -mb-2"
			>
				<FlagLabel
					v-if="post.flags.AI"
					label="Contenu généré par IA"
					:icon="SparklesIcon"
				/>
			</div>
			<div
				v-if="medias.length"
				class="grid gap-1 -mx-2"
				:class="medias.length > 1 ? 'grid-cols-2' : 'grid-cols-1'"
			>
				<Media
					v-for="(media, index) in medias"
					:key="media.id"
					:data="media"
					:force-ratio="medias.length > 1 ? '4:3' : undefined"
					:class="
						medias.length % 2 === 1 &&
						index === 0 &&
						medias.length > 1
							? 'col-span-2'
							: ''
					"
				/>
			</div>
			<PostCard v-if="quotePost" :data="quotePost" class="-mx-2" />
			<div
				class="break-after-all wrap-break-word post-content -mx-2 overflow-x-visible overflow-y-auto"
				:class="post.parentId ? 'max-h-96' : 'max-h-144'"
				v-html="rendered || '<em>Vide.</em>'"
				@click.self="$router.push(`/posts/${post.id}`)"
			/>
			<div class="flex flex-col gap-2" v-if="banners.length">
				<AttachmentBanner
					v-for="banner in banners"
					:key="banner.id"
					:data="banner"
					class="-mx-2"
				/>
			</div>
		</template>

		<div
			class="flex items-center gap-4"
			:class="disabled ? 'cursor-disabled opacity-50' : ''"
		>
			<div class="flex items-center gap-1" @click="toggleLike">
				<HeartSolidIcon
					class="text-red-500 h-6 w-6 cursor-pointer"
					v-if="post.interaction.liked"
				/>
				<HeartIcon class="h-6 w-6 cursor-pointer" v-else />
				<span class="text-lg">{{
					toLitteral(post.stats.reactions.like || 0)
				}}</span>
			</div>
			<div class="flex items-center gap-1" @click="goToWrite">
				<ArrowPathRoundedSquareIcon
					class="h-6 w-6 cursor-pointer"
					:class="{
						'text-success': post.interaction.quoted,
					}"
				/>
				<span class="text-lg">{{
					toLitteral(post.stats.quotes || 0)
				}}</span>
			</div>
			<div
				class="flex items-center gap-1"
				@click="
					disabled ? null : $router.push(`/posts/${post.id}#compose`)
				"
			>
				<ChatBubbleOvalLeftEllipsisIcon
					class="h-6 w-6 cursor-pointer"
				/>
				<span class="text-lg">{{
					toLitteral(post.stats.answers || 0)
				}}</span>
			</div>
			<div
				class="flex items-center gap-1"
				v-if="post.flags.NFE && isWarningDismissed"
				@click="isWarningDismissed = false"
			>
				<EyeSlashIcon class="h-6 w-6 cursor-pointer" />
				<span class="text-lg">Masquer</span>
			</div>
			<div class="grow" />
			<div class="flex items-center gap-1">
				<ChartBarIcon class="h-6 w-6 cursor-pointer" />
				<span class="text-lg">{{
					toLitteral(post.stats.visits || 0)
				}}</span>
			</div>
			<div
				class="flex items-center gap-1"
				@click="disabled ? null : copyLinkToClipboard"
			>
				<PaperAirplaneIcon class="h-6 w-6 cursor-pointer" />
			</div>
			<!--div class="flex items-center gap-1">
				<BookmarkIcon class="h-6 w-6 cursor-pointer" />
			</div-->
		</div>
	</Box>

	<Menu v-if="isMenuOpen" @close="isMenuOpen = false" :actions="actions" />
	<Dialog
		title="Supprimer la publication ?"
		description="Cette action est irréversible."
		v-if="isDeleteMenuOpen"
		@close="
			disabled
				? null
				: () => {
						isDeleteMenuOpen = false;
					}
		"
		:actions="[
			{
				label: 'Annuler',
				handler: async () => {},
			},
			{
				label: 'Confirmer',
				icon: TrashIcon,
				variant: 'danger',
				handler: async () => {
					try {
						await $api('/posts/' + data.id, { method: 'DELETE' });
						navigateTo('/discover');
					} catch (e: any) {
						console.error(
							'Erreur lors de la suppression du post:',
							e,
						);
					}
				},
			},
		]"
	/>

	<Popup v-if="isFriendOnlyPopupOpen" @close="isFriendOnlyPopupOpen = false">
		<Box class="w-full sm:w-lg">
			<h2 class="text-2xl text-tertiary font-semibold font-title">
				Publication "amis uniquement"
			</h2>
			<p>
				Vous voyez cette publication car l'auteur vous a désigné(e)
				comme étant l'un de ses amis. Vous pouvez faire de même en
				allant sur son profil, en le suivant puis en cliquant sur
				"Ajouter aux amis".
			</p>
			<Warning class="-mx-2" title="Vos réponses ne sont pas invisibles">
				Si vous répondez à cette publication, la visibilité de votre
				réponse dépendra de celle que vous choisirez et non de celle de
				la publication d'origine. Il est possible que certains
				utilisateurs voient votre réponse sans voir la publication
				d'origine, et inversement.
			</Warning>
			<Button
				label="Fermer"
				:handler="
					() => {
						isFriendOnlyPopupOpen = false;
					}
				"
				variant="link"
			/>
		</Box>
	</Popup>
</template>
