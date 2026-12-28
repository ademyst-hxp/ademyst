<script setup lang="ts">
import { convertToLitteralDuration } from "~/utils/date";

import { groupAttachments } from "~~/shared/utils/attachments";
import { smoothMarkdownSlice } from "~~/shared/utils/markdown";

import type { Post } from "~~/shared/models/interactions";
import PostCard from "./PostCard.vue";
import PostList from "./PostList.vue";

import {
	ArrowPathRoundedSquareIcon,
	ArrowTrendingUpIcon,
	ChartBarIcon,
	ChatBubbleLeftRightIcon,
	ChatBubbleOvalLeftEllipsisIcon,
	ChevronRightIcon,
	ClipboardDocumentIcon,
	EyeIcon,
	FlagIcon,
	HeartIcon,
	LinkIcon,
	PencilIcon,
	ScaleIcon,
	ShareIcon,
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
import SocialShare from "../../SocialShare.vue";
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
		deployed?: boolean;
		answersPreview?: {
			channel?: "all" | "following" | null;
			max?: number;
			showSeeMore?: boolean;
		};
	}>(),
	{
		triggerPostVisit: false,
		disabled: false,
		deployed: false,
		answersPreview: () => ({
			channel: null,
			max: 3,
			showSeeMore: true,
		}),
	},
);

const emit = defineEmits<{
	(event: "post-click"): void;
}>();

const handleContentClick = (event: MouseEvent) => {
	if (event.target instanceof Element && event.target.closest("a")) return;

	emit("post-click");
};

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

const { data: answers } = useAsyncData(
	computed(() => `post-${post.value.id}-answers`),
	async () => {
		const response = await $api<{ data: Post[] }>(
			"/posts/" + post.value.id + "/answers",
			{
				method: "GET",
				query: {
					channel: props.answersPreview?.channel ?? null,
					limit: props.answersPreview?.max ?? 3,
				},
			},
		);
		return response.data;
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

const { origin } = useRequestURL();
const shareLink = computed(() => `${origin}/posts/${props.data.id}`);
const isShareOpen = ref(false);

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
		label: "Partager la publication",
		icon: ShareIcon,
		handler: () => {
			isShareOpen.value = true;
		},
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
const isAiPopupOpen = ref(false);
const isStatsPopupOpen = ref(false);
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
	return $md.render(
		props.deployed || props.data.content.length <= 350
			? props.data.content
			: smoothMarkdownSlice(props.data.content, 350),
	);
});
</script>
<template>
	<article
		ref="postElement"
		:key="'post-' + post.id"
		:id="'post-' + post.id"
		class="shrink-0 flex flex-col gap-2"
		v-bind="$attrs"
	>
		<div class="flex items-center gap-2">
			<ProfileRow :data="post.profile" />
			<div class="grow" />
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
				class="flex flex-col justify-center items-center gap-2 bg-warning/15 border border-warning rounded-xl text-center p-8 ml-12 -mr-2 md:p-16 sm:ml-10 sm:-mr-4"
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
				v-if="post.flags.AI || post.visibility === 'friends'"
				class="flex flex-wrap items-center gap-1 pl-14"
			>
				<FlagLabel
					v-if="post.flags.AI"
					label="IA"
					:icon="SparklesIcon"
					variant="ai"
					class="cursor-pointer"
					@click="isAiPopupOpen = true"
					tabindex="0"
					aria-label="Cette publication a été générée par une intelligence artificielle. Cliquez pour plus d'informations."
				/>
				<FlagLabel
					v-if="post.visibility === 'friends'"
					label="Amis"
					:icon="HeartSolidIcon"
					variant="friendship"
					class="cursor-pointer"
					@click="isFriendOnlyPopupOpen = true"
					tabindex="0"
					aria-label="Cette publication est réservée aux amis du créateur. Cliquez pour plus d'informations."
				/>
			</div>
			<div
				v-if="post.parentId"
				class="flex items-center gap-1 text-surface-text-muted pl-14 -mb-2"
			>
				<ChatBubbleLeftRightIcon class="h-4 w-4" />
				<p class="text-sm">
					En réponse à
					<RouterLink
						:to="`/posts/${post.parentId}`"
						class="styled-link text-text"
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
				v-if="medias.length"
				class="grid gap-1 pl-14"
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
			<div
				class="break-after-all wrap-break-word post-content pl-14 overflow-x-visible overflow-y-auto cursor-pointer"
				:class="post.parentId ? 'max-h-96' : 'max-h-144'"
				v-html="rendered || '<em>Vide.</em>'"
				@click="handleContentClick"
			/>
			<p
				v-if="post.content.length > 350 && !props.deployed"
				class="flex items-center gap-0.5 text-sm text-surface-text-muted font-medium pl-14 cursor-pointer hover:text-surface-text"
				@click="handleContentClick"
			>
				Afficher la publication
				<ChevronRightIcon class="h-4 w-4 stroke-2" />
			</p>
			<template v-if="banners.length > 0">
				<div
					class="flex flex-col gap-2 ml-12 -mr-2 sm:ml-10"
					v-if="deployed"
				>
					<AttachmentBanner
						v-for="banner in banners"
						:key="banner.id"
						:data="banner"
					/>
				</div>
				<div
					v-else
					class="flex items-center gap-1.5 text-surface-text-muted pl-14"
				>
					<LinkIcon class="text-surface-text h-5 w-5" />
					<span
						v-if="banners[0]?.type === 'link' && banners[0]?.link"
					>
						<a
							:href="banners[0].link"
							class="styled-link text-text"
						>
							{{ getLinkInfo(banners[0].link).hostname }}
						</a>
						<template v-if="banners.length > 1">
							et {{ banners.length - 1 }} autre{{
								banners.length > 1 ? "s" : ""
							}}
						</template>
					</span>
					<span v-else>
						{{ banners.length }} pièce jointe{{
							banners.length > 1 ? "s" : ""
						}}
					</span>
				</div>
			</template>
			<PostCard
				v-if="quotePost"
				:data="quotePost"
				class="ml-12 -mr-2 sm:ml-10 sm:-mr-4"
			/>
		</template>
		<Button
			v-if="post.flags.NFE && isWarningDismissed"
			:icon="EyeSlashIcon"
			label="Masquer"
			variant="warning"
			size="small"
			class="ml-14"
			:handler="
				() => {
					isWarningDismissed = false;
				}
			"
		/>

		<hr
			class="bg-surface-border/50 border-transparent max-w-64 h-px ml-14"
		/>

		<div
			class="flex items-center gap-4 pl-14"
			:class="disabled ? 'cursor-disabled opacity-50' : ''"
		>
			<button
				type="button"
				class="flex items-center gap-1 cursor-pointer"
				@click="toggleLike"
			>
				<HeartSolidIcon
					class="text-like h-6 w-6 duration-200 hover:text-like-hover"
					v-if="post.interaction.liked"
				/>
				<HeartIcon class="h-6 w-6 cursor-pointer" v-else />
				<span class="text-lg">{{
					toLitteral(post.stats.reactions.like || 0)
				}}</span>
			</button>
			<button
				type="button"
				class="flex items-center gap-1 cursor-pointer"
				@click="goToWrite"
			>
				<ArrowPathRoundedSquareIcon
					class="h-6 w-6"
					:class="{
						'text-success': post.interaction.quoted,
					}"
				/>
				<span class="text-lg">{{
					toLitteral(post.stats.quotes || 0)
				}}</span>
			</button>
			<button
				type="button"
				class="flex items-center gap-1 cursor-pointer"
				@click="
					disabled ? null : $router.push(`/posts/${post.id}#compose`)
				"
			>
				<ChatBubbleOvalLeftEllipsisIcon class="h-6 w-6" />
				<span class="text-lg">{{
					toLitteral(post.stats.answers || 0)
				}}</span>
			</button>
			<div class="grow" />
			<button
				type="button"
				class="flex items-center gap-1 cursor-pointer"
				@click="
					disabled
						? null
						: isStatsPopupOpen = true
				"
			>
				<ChartBarIcon class="h-6 w-6 cursor-pointer" />
				<span class="text-lg">{{
					toLitteral(post.stats.visits || 0)
				}}</span>
			</button>
		</div>
		<PostList
			v-if="
				props.answersPreview?.channel !== null &&
				answers &&
				(answers?.length ?? 0) > 0
			"
			:posts="answers"
			:triggerPostVisit="triggerPostVisit"
			class="-mr-4 sm:-mr-8"
			:class="{
				'-ml-4 sm:ml-6': true, // En préparation pour les threads, qui ne seront pas indentés
			}"
			@post-click="$router.push(`/posts/${post.id}#compose`)"
		/>
		<div
			v-if="
				props.answersPreview?.channel !== null &&
				answers &&
				(answers?.length ?? 0) > 0 &&
				props.answersPreview?.showSeeMore
			"
			class="flex items-center gap-1 text-sm text-surface-text-muted font-medium pl-14 cursor-pointer hover:text-surface-text"
			@click="$router.push(`/posts/${post.id}#compose`)"
		>
			Afficher {{ post.stats.answers || 0 }} réponse{{
				post.stats.answers <= 1 ? "" : "s"
			}}
			<ChevronRightIcon class="h-4 w-4 stroke-2" />
		</div>
	</article>

	<Menu v-if="isMenuOpen" @close="isMenuOpen = false" :actions="actions" />
	<SocialShare
		v-if="isShareOpen"
		title="Partager la publication"
		:link="shareLink"
		:quote-id="props.data.id"
		@close="isShareOpen = false"
	/>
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
			<h2 class="text-2xl text-friendship font-semibold font-title">
				Publication "amis uniquement"
			</h2>
			<p>
				Vous voyez cette publication car l'auteur vous a désigné(e)
				comme étant l'un de ses amis. Vous pouvez faire de même en
				allant sur son profil, en le suivant puis en cliquant sur
				"Ajouter aux amis".
			</p>
			<Warning title="Vos réponses ne sont pas invisibles">
				Si vous répondez à cette publication, la visibilité de votre
				réponse dépendra de celle que vous choisirez et non de celle de
				la publication d'origine. Il est possible que certains
				utilisateurs voient votre réponse sans voir la publication
				d'origine, et inversement.
			</Warning>
			<Button
				label="Fermer"
				variant="link"
				:handler="
					() => {
						isFriendOnlyPopupOpen = false;
					}
				"
			/>
		</Box>
	</Popup>

	<Popup v-if="isAiPopupOpen" @close="isAiPopupOpen = false">
		<Box class="w-full sm:w-lg">
			<h2 class="text-2xl text-ai font-semibold font-title">
				Contenu IA
			</h2>
			<p>
				Ademyst oblige les utilisateurs à signaler les publications
				générées partiellement ou totalement par une intelligence
				artificielle. Cela permet aux autres utilisateurs de savoir
				lorsque le contenu qu'ils lisent n'a pas été entièrement créé
				par un humain.
			</p>
			<p>
				<RouterLink
					to="/legal/terms"
					class="styled-link text-text font-medium"
				>
					Article 7 des CGU sur les contenus IA
				</RouterLink>
				.
			</p>
			<Warning title="Changements prévus">
				La politique concernant les contenus IA va bientôt changer. Voir
				la publicaton explicative pour en savoir plus.
				<Button
					label="Voir la publication"
					variant="link"
					:handler="
						() => {
							navigateTo('/posts/0005e853b6');
						}
					"
				/>
			</Warning>
			<Button
				label="Fermer"
				variant="link"
				:handler="
					() => {
						isAiPopupOpen = false;
					}
				"
			/>
		</Box>
	</Popup>

	<Popup v-if="isStatsPopupOpen" @close="isStatsPopupOpen = false">
		<Box class="w-full sm:w-lg">
			<h2 class="text-2xl font-semibold font-title">
				Statistiques de la publication
			</h2>
			<div class="flex flex-col">
				<div class="flex items-center gap-1">
					<EyeIcon class="h-6 w-6" />
					<p class="text-lg">
						{{ toLitteral(post.stats.visits || 0) }}
					</p>
					<span class="text-surface-text-muted">
						visite{{ post.stats.visits > 1 ? "s" : "" }}
					</span>
				</div>
				<div class="flex items-center gap-1">
					<HeartIcon class="h-6 w-6" />
					<p class="text-lg">
						{{ toLitteral(post.stats.reactions.like || 0) }}
					</p>
					<span class="text-surface-text-muted">
						réactions "j'aime"
					</span>
				</div>
				<div class="flex items-center gap-1">
					<ArrowPathRoundedSquareIcon class="h-6 w-6" />
					<p class="text-lg">
						{{ toLitteral(post.stats.quotes || 0) }}
					</p>
					<span class="text-surface-text-muted">
						citation{{ post.stats.quotes > 1 ? "s" : "" }}
					</span>
				</div>
				<div class="flex items-center gap-1">
					<ChatBubbleOvalLeftEllipsisIcon class="h-6 w-6" />
					<p class="text-lg">
						{{ toLitteral(post.stats.answers || 0) }}
					</p>
					<span class="text-surface-text-muted">
						réponses{{ post.stats.answers > 1 ? "s" : "" }}
					</span>
				</div>
				<hr class="bg-surface-border/50 border-transparent max-w-64 h-px my-2" />
				<div class="flex items-center gap-1">
					<ArrowTrendingUpIcon class="h-6 w-6" />
					<p class="text-lg">
						{{ toLitteral(post.stats.score || 0) }}
					</p>
					<span class="text-surface-text-muted">
						score de recommandation
					</span>
				</div>
			</div>
			<Button
				label="Fermer"
				variant="link"
				:handler="
					() => {
						isStatsPopupOpen = false;
					}
				"
			/>
		</Box>
	</Popup>
</template>
