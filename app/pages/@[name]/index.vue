<script setup lang="ts">
import type { Post } from "~~/shared/models/interactions";
import type { Profile } from "~~/shared/models/profiles";
import type { Relationship } from "~~/shared/models/profiles";
import type { ProfileReport } from "~~/shared/models/reports";
import type { Badge } from "~~/shared/models/shop";

import EmptyData from "@/components/page/EmptyData.vue";
import Header from "@/components/page/Header.vue";
import Section from "~/components/page/Section.vue";
import PostList from "~/components/elements/posts/PostList.vue";
import ProfileBox from "~/components/elements/profile/ProfileBox.vue";

import SocialIcon from "~/components/elements/profile/SocialIcon.vue";
import SocialShare from "~/components/SocialShare.vue";

import {
	ArrowPathIcon,
	AtSymbolIcon,
	EllipsisVerticalIcon,
	FlagIcon,
	HeartIcon,
	ScaleIcon,
	ShareIcon,
	UserMinusIcon,
} from "@heroicons/vue/24/outline";
import {
	BuildingOffice2Icon,
	MapPinIcon,
	ShieldCheckIcon,
} from "@heroicons/vue/24/outline";

import PostView from "~/components/elements/posts/Post.vue";
import ProfileReportBox from "~/components/elements/moderation/ProfileReport.vue";
import BadgeInfo from "~/components/elements/profile/BadgeInfo.vue";

type ProfileResponse = {
	status: "ok";
	profile: Profile;
	canFollowDirectly: boolean;
};

const route = useRoute();
const { $api } = useNuxtApp();

const { followUser, unfollowUser, friendUser, unfriendUser } = useRelations();

const { session, refresh: refreshSession } = useAuthSession();

await refreshSession();

const name = computed(() => {
	const raw = route.params.name;
	return Array.isArray(raw) ? raw[0] : raw;
});

const requestKey = computed(() => `profile-${name.value ?? "missing"}`);
const postsRequestKey = computed(() => `posts-${name.value ?? "missing"}`);
const followingRequestKey = computed(
	() => `following-${name.value ?? "missing"}`,
);
const followersRequestKey = computed(
	() => `followers-${name.value ?? "missing"}`,
);

const { data, pending } = await useAsyncData(requestKey, async () => {
	if (!name.value) throw createError({ statusCode: 400 });

	return $api<ProfileResponse>(`/users/${encodeURIComponent(name.value)}`);
});

const PAGE_SIZE = 20;

// Same shape for /posts, /following and /followers: the items live under a
// different key, and `next`/`hasNext` are missing from the "partial" answer
// returned for a private profile.
const fetchList = async <T,>(
	resource: "posts" | "following" | "followers",
	offset: number,
	userName = name.value,
): Promise<ListPage<T>> => {
	if (!userName) throw createError({ statusCode: 400 });

	const response = await $api<Record<string, any>>(
		`/users/${encodeURIComponent(userName)}/${resource}`,
		{ query: { limit: PAGE_SIZE, offset } },
	);

	const items = (response[resource] ?? []) as T[];

	return {
		items,
		next:
			typeof response.next === "number"
				? response.next
				: offset + items.length,
		hasNext: response.hasNext === true,
	};
};

const postsList = usePaginatedList<Post>((offset) =>
	fetchList<Post>("posts", offset),
);
const followingList = usePaginatedList<Profile>((offset) =>
	fetchList<Profile>("following", offset),
);
const followersList = usePaginatedList<Profile>((offset) =>
	fetchList<Profile>("followers", offset),
);

// Lists loaded so far (first page + the following ones).
const posts = postsList.items;
const following = followingList.items;
const followers = followersList.items;
const postsHasNext = postsList.hasNext;

const { data: firstPosts } = await useAsyncData(postsRequestKey, () =>
	fetchList<Post>("posts", 0),
);
const { data: firstFollowing } = await useAsyncData(followingRequestKey, () =>
	fetchList<Profile>("following", 0),
);
const { data: firstFollowers } = await useAsyncData(followersRequestKey, () =>
	fetchList<Profile>("followers", 0),
);

// Seeded from the first pages, and again when another profile is opened.
watch(firstPosts, (page) => postsList.reset(page), { immediate: true });
watch(firstFollowing, (page) => followingList.reset(page), {
	immediate: true,
});
watch(firstFollowers, (page) => followersList.reset(page), {
	immediate: true,
});

const profile = computed(() => data.value?.profile ?? null);
const stats = computed(
	() => profile.value?.stats ?? { following: 0, followers: 0 },
);
const relationship = ref<Relationship>({
	me: false,
	requesting: false,
	requested: false,
	following: false,
	followed: false,
	friend: false,
	blocking: false,
});

watch(
	() => data.value?.profile.relationships,
	(value) => {
		if (value) {
			relationship.value = { ...value };
		}
	},
	{ immediate: true },
);

const canFollowDirectly = computed(() => data.value?.canFollowDirectly ?? true);

const handleFollow = async () => {
	if (!profile.value) return;

	const response = await followUser(profile.value.name);

	if (response?.message === "Follow request sent") {
		relationship.value.requesting = true;
		relationship.value.following = false;
	} else if (response?.message === "Now following this user") {
		relationship.value.following = true;
		relationship.value.requesting = false;
	}
};

const handleUnfollow = async () => {
	if (!profile.value) return;

	const response = await unfollowUser(profile.value.name);

	if (
		response?.message === "Follow request cancelled" ||
		response?.message === "Unfollowed user successfully"
	) {
		relationship.value.requesting = false;
		relationship.value.following = false;
		relationship.value.friend = false;
	}
};

const followLabel = computed(() => {
	if (relationship.value.requesting) return "Annuler la demande";
	if (relationship.value.following) return "Se désabonner";
	return canFollowDirectly.value
		? `Suivre ${profile.value?.displayName || profile.value?.name || "ce profil"}`
		: "Demander à suivre";
});

const isMe = computed(() => relationship.value.me);
const canFollow = computed(
	() =>
		session.value &&
		!isMe.value &&
		!relationship.value.requesting &&
		!relationship.value.me &&
		!relationship.value.following &&
		!relationship.value.blocking,
);

/********************/

const tabs = ref<{ label: string; value: string }[]>([
	{ label: "Publications", value: "posts" },
	{ label: "Suivis", value: "following" },
	{ label: "Abonnés", value: "followers" },
]);

/*********************/

const newReport = ref<ProfileReport>(
	(() => {
		const _report = emptyProfileReport();
		if (profile.value) _report.reportedProfile = profile.value;
		return _report;
	})(),
);

watch(profile, (value) => {
	if (value) {
		newReport.value.reportedProfile = value;
	}
});

const submitReport = async () => {
	if (!profile.value) return;

	const response = await $api<ProfileReport>(
		`/users/${encodeURIComponent(profile.value.name)}/report`,
		{
			method: "POST",
			body: newReport.value,
		},
	);

	if (response) {
		newReport.value = response;
	}
};

/*********************/

const tab = ref("posts");
const isShareOpen = ref(false);

// One sentinel for the three lists: it loads the next page of the open tab.
const activeList = () =>
	tab.value === "posts"
		? postsList
		: tab.value === "following"
			? followingList
			: tab.value === "followers"
				? followersList
				: null;

const loadingMore = computed(() => activeList()?.loadingMore.value ?? false);

const { sentinel, recheck } = useScrollSentinel(
	async () => (await activeList()?.loadMore()) ?? false,
	() => activeList()?.hasNext.value ?? false,
);

// The sentinel may already be on screen when another tab is opened.
watch(tab, () => nextTick(recheck));

const profileMenuOptions = computed<
	{
		label: string;
		description?: string;
		icon?: Component;
		danger?: boolean;
		handler: string | (() => void);
	}[]
>(() => {
	const options: {
		label: string;
		description?: string;
		icon?: Component;
		danger?: boolean;
		handler: string | (() => void);
	}[] = [
		{
			label: "Partager le profil",
			icon: ShareIcon,
			handler: () => {
				isShareOpen.value = true;
			},
		},
		{
			label: "Copier le nom d'utilisateur",
			icon: AtSymbolIcon,
			handler: () => {
				navigator.clipboard.writeText(profile.value?.name ?? "");
				alert("Lien copié dans le presse-papiers !");
			},
		},
	];

	if (relationship.value.friend) {
		options.push({
			label: "Supprimer un ami",
			icon: UserMinusIcon,
			handler: () => {
				unfriendUser(profile.value!.name, () => {
					relationship.value.friend = false;
				});
			},
		});
	} else if (relationship.value.following) {
		options.push({
			label: "Ajouter en ami",
			description: `${profile.value?.displayName || profile.value?.name} pourra voir des publications exclusives.`,
			icon: HeartIcon,
			handler: () => {
				friendUser(profile.value!.name, () => {
					relationship.value.friend = true;
				});
			},
		});
	}

	if (!relationship.value.me) {
		options.push({
			label: "Signaler le profil",
			icon: FlagIcon,
			danger: true,
			handler: () => {
				newReport.value.reportedProfile = profile.value!;
				tab.value = "report";
			},
		});
	}

	if ((session.value?.profile.level ?? 0) >= 6) {
		options.push({
			label: "Modérer le profil",
			icon: ScaleIcon,
			handler: () => {
				navigateTo(`/@${profile.value?.name}/moderate`);
			},
		});
	}

	return options;
});

const profileActionsOptions = computed<
	{
		label: string;
		icon: Component;
		onClick: () => void;
	}[]
>(() => {
	const options: {
		label: string;
		icon: Component;
		onClick: () => void;
	}[] = [];

	if (profileMenuOptions.value.length > 0) {
		options.push({
			label: "Plus d'options",
			icon: EllipsisVerticalIcon,
			onClick: () => (isProfileMenuOpen.value = !isProfileMenuOpen.value),
		});
	}

	if (session.value) {
		options.push({
			label: "Signaler le profil",
			icon: FlagIcon,
			onClick: () => {
				newReport.value.reportedProfile = profile.value!;
				tab.value = "report";
			},
		});
	}

	return options;
});

const isProfileMenuOpen = ref(false);

const focusedBadge = ref<Badge | null>(null);

/********************/

definePageMeta({
	layout: "default",
});

useHead({
	title: profile.value
		? `${profile.value.displayName || profile.value.name} | Ademyst`
		: "Profil introuvable | Ademyst",
	meta: [
		{
			name: "description",
			content: profile.value?.bio ?? "Profil utilisateur sur Ademyst.",
		},
		{
			name: "keywords",
			content: `Beam, Ademyst, Profil, ${
				profile.value?.displayName ||
				profile.value?.name ||
				"Utilisateur"
			}`,
		},
		{
			name: "author",
			content:
				profile.value?.displayName || profile.value?.name || "Ademyst",
		},
		{
			name: "viewport",
			content: "width=device-width, initial-scale=1.0",
		},
		// Pas de balise robots ici : la directive d'indexation est envoyée
		// par server/middleware/seo-robots.ts (X-Robots-Tag).
		{
			name: "theme-color",
			content: profile.value?.badge?.color ?? "#ff7050",
		},
		{
			property: "og:title",
			content: profile.value
				? `${profile.value.displayName || profile.value.name} | Ademyst`
				: "Profil introuvable | Ademyst",
		},
		{
			property: "og:description",
			content: profile.value?.bio ?? "Profil utilisateur sur Ademyst.",
		},
		{
			property: "og:image",
			content: profile.value
				? `/api/v1/users/${profile.value.name}/avatar.webp`
				: "/images/default_avatar.png",
		},
		{
			property: "og:url",
			content: profile.value
				? `https://ademyst.ejnalo.com/@${profile.value.name}`
				: "https://ademyst.ejnalo.com/",
		},
		{
			property: "og:type",
			content: "profile",
		},
		{
			name: "twitter:card",
			content: "summary_large_image",
		},
		{
			name: "twitter:title",
			content: profile.value
				? `${profile.value.displayName || profile.value.name} | Ademyst`
				: "Profil introuvable | Ademyst",
		},
		{
			name: "twitter:description",
			content: profile.value?.bio ?? "Profil utilisateur sur Ademyst.",
		},
		{
			name: "twitter:image",
			content: profile.value
				? `/api/v1/users/${profile.value.name}/avatar.webp`
				: "/images/default_avatar.png",
		},
	],
});

usePage({
	title: profile.value
		? `${profile.value.displayName || profile.value.name}`
		: "Profil introuvable",
	actions: profileActionsOptions.value,
});
</script>
<template>
	<Header class="items-center">
		<img
			:src="`/api/v1/users/${profile?.name}/avatar.webp`"
			class="w-48 h-48 rounded-full"
		/>

		<div class="flex flex-col items-center gap-4 w-full">
			<div class="-space-y-1">
				<div
					v-if="pending"
					class="bg-muted rounded-full h-3 w-32 animate-pulse"
				/>

				<h1
					v-else
					class="flex justify-center items-center gap-2 text-3xl font-bold text-center"
				>
					{{
						profile?.displayName ??
						(profile?.name ? `@${profile.name}` : "Ghost")
					}}
					<img
						v-if="profile?.badge"
						:src="`/api/v1/badges/${profile?.badge?.id}/icon.png`"
						:alt="profile?.badge?.name"
						class="h-6 w-6"
					/>
				</h1>

				<div
					v-if="pending"
					class="bg-muted rounded-full h-3 w-24 animate-pulse"
				/>

				<span
					v-else
					class="block text-surface-text-muted text-lg font-semibold text-center"
				>
					{{ `@${profile?.name ?? "ghost"}` }}
				</span>
			</div>

			<RouterLink
				v-if="profile?.badges && profile?.badges.length > 0"
				:to="`/@${profile.name}/badges`"
				class="flex items-center gap-1.5 bg-surface text-surface-text border border-surface-border rounded-full px-2 py-1.5"
			>
				<img
					:key="badge.id"
					v-for="badge in profile?.badges.slice(0, 3)"
					:src="`/api/v1/badges/${badge.id}/icon.png`"
					:alt="badge.name"
					class="cursor-pointer h-5 w-5"
					@click="focusedBadge = badge"
				/>
			</RouterLink>

			<div class="flex flex-col items-center gap-2 max-w-xl">
				<span
					v-if="profile?.pronouns"
					class="block text-surface-text-muted text-center"
				>
					{{ profile.pronouns }}
				</span>

				<div
					v-if="profile?.corporation || profile?.location"
					class="flex items-center gap-2"
				>
					<span
						v-if="profile?.corporation"
						class="flex items-center gap-1 text-surface-text-muted text-center"
					>
						<BuildingOffice2Icon
							class="w-5 h-5 text-surface-text-muted"
						/>
						{{ profile.corporation }}
					</span>
					<div
						v-if="profile?.corporation && profile?.location"
						class="w-0.5 h-4 rounded-full bg-surface-text-muted/50"
					></div>
					<span
						v-if="profile?.location"
						class="flex items-center gap-1 text-surface-text-muted text-center"
					>
						<MapPinIcon class="w-5 h-5 text-surface-text-muted" />
						{{ profile.location }}
					</span>
				</div>

				<p v-if="profile?.bio" class="text-surface-text text-center">
					{{ profile.bio }}
				</p>
			</div>

			<hr
				class="bg-surface-border border-0 rounded-full w-full max-w-72 h-0.5 my-4"
			/>

			<div class="flex items-center gap-8 w-full 2xl:w-1/2">
				<div class="flex flex-col items-center w-1/3 -space-y-1">
					<span class="text-3xl font-bold">{{
						toLitteral(posts.length) + (postsHasNext ? "+" : "")
					}}</span>
					<span class="text-surface-text-muted">Publications</span>
				</div>

				<div class="flex flex-col items-center w-1/3 -space-y-1">
					<span class="text-3xl font-bold">{{
						toLitteral(stats.following)
					}}</span>
					<span class="text-surface-text-muted">Suivis</span>
				</div>

				<div class="flex flex-col items-center w-1/3 -space-y-1">
					<span class="text-3xl font-bold">{{
						toLitteral(stats.followers)
					}}</span>
					<span class="text-surface-text-muted">Abonnés</span>
				</div>
			</div>
		</div>

		<section
			v-if="
				profile &&
				(isMe ||
					canFollow ||
					relationship?.following ||
					relationship?.requesting)
			"
			class="flex flex-wrap gap-2 justify-center items-center w-full"
		>
			<Button
				v-if="isMe"
				label="Modifier le profil"
				size="medium"
				handler="/settings/profile"
			/>

			<Button
				v-if="canFollow"
				:label="followLabel"
				size="medium"
				:handler="handleFollow"
			/>

			<Button
				v-else-if="relationship.following || relationship.requesting"
				variant="secondary"
				size="medium"
				:label="
					relationship.requesting
						? 'Annuler la demande'
						: 'Se désabonner'
				"
				:handler="handleUnfollow"
			/>
		</section>
	</Header>

	<TabBar
		v-model="tab"
		:tabs="tabs"
	/>

	<Section v-if="tab === 'posts'" removePadding>
		<PostList :posts="posts" triggerPostVisit />

		<EmptyData
			v-if="!posts.length && !pending"
			title="Aucune publication trouvée"
			message="Cet utilisateur n'a pas encore publié de contenu."
		/>
	</Section>

	<Section v-if="tab === 'following'">
		<div
			v-if="following.length && !pending"
			class="grid grid-cols-1 gap-2 sm:max-lg:grid-cols-2 xl:grid-cols-3"
		>
			<ProfileBox
				v-for="followed in following"
				:key="followed.id"
				:data="followed"
				class="cursor-pointer"
				@click="$router.push(`/@${followed.name}`)"
			/>
		</div>
		<EmptyData
			v-else-if="!pending"
			title="Aucun utilisateur trouvé"
			message="Cet utilisateur ne suit personne."
		/>
	</Section>

	<Section v-if="tab === 'followers'">
		<div
			v-if="followers.length && !pending"
			class="grid grid-cols-1 gap-2 sm:max-lg:grid-cols-2 xl:grid-cols-3"
		>
			<ProfileBox
				v-for="follower in followers"
				:key="follower.id"
				:data="follower"
				class="cursor-pointer"
				@click="$router.push(`/@${follower.name}`)"
			/>
		</div>
		<EmptyData
			v-else-if="!pending"
			title="Aucun utilisateur trouvé"
			message="Cet utilisateur n'a pas d'abonnés."
		/>
	</Section>

	<Section v-if="tab === 'report'">
		<ProfileReportBox
			:key="newReport.id"
			:data="newReport"
			:editable="true"
		>
			<template #edit-actions>
				<Button
					label="Signaler"
					:icon="FlagIcon"
					variant="danger"
					:handler="submitReport"
				/>
			</template>
		</ProfileReportBox>
	</Section>

	<!-- Pagination sentinel (hidden, hence never observed, outside the lists) -->
	<div
		v-show="tab !== 'report'"
		ref="sentinel"
		class="flex justify-center py-6 text-muted"
	>
		<ArrowPathIcon v-if="loadingMore" class="w-6 h-6 animate-spin" />
	</div>

	<SocialShare
		v-if="isShareOpen"
		title="Partager le profil"
		:link="`https://ademyst.ejnalo.com/@${profile?.name}`"
		@close="isShareOpen = false"
	/>
	<Menu
		v-if="isProfileMenuOpen"
		label="Plus d'options"
		:actions="profileMenuOptions"
		@close="isProfileMenuOpen = false"
	/>
	<BadgeInfo
		v-if="focusedBadge"
		:badge="focusedBadge"
		@close="focusedBadge = null"
	/>
</template>
