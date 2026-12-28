<script setup lang="ts">
import type { Post } from "~~/shared/models/interactions";
import type { ListPage } from "~/composables/usePaginatedList";

import { ArrowPathIcon, UserGroupIcon } from "@heroicons/vue/24/outline";

import Section from "~/components/page/Section.vue";

import EmptyData from "~/components/page/EmptyData.vue";
import PostList from "~/components/elements/posts/PostList.vue";

const { $api } = useNuxtApp();
const PAGE_SIZE = 20;

const fetchPage = async (offset: number): Promise<ListPage<Post>> => {
	const response = await $api<{
		posts: Post[];
		next: number;
		hasNext: boolean;
	}>("/feed/top/posts", {
		query: { limit: PAGE_SIZE, offset },
	});

	return {
		items: response.posts,
		next: response.next,
		hasNext: response.hasNext,
	};
};

const { items, hasNext, loadingMore, reset, loadMore } =
	usePaginatedList<Post>(fetchPage);

const { data, pending, error } = await useAsyncData("top-posts", () =>
	fetchPage(0),
);

watch(data, (page) => reset(page), { immediate: true });

const { sentinel, recheck } = useScrollSentinel(loadMore, () => hasNext.value);

watch(pending, (value) => {
	if (!value) nextTick(recheck);
});

definePageMeta({
	title: "Ademyst: Classements des publications",
	description: "Découvrez les publications les plus populaires sur Ademyst.",
	middleware: ["auth"],
});

useHead({
	title: "Ademyst: Classements des publications",
	meta: [
		{
			name: "description",
			content:
				"Découvrez les publications les plus populaires sur Ademyst.",
		},
		{
			name: "robots",
			content: "noindex, nofollow",
		},
	],
});

usePage({
	title: "Top des publications",
	canGoBack: true,
	actions: [
		{
			label: "Actualiser",
			icon: ArrowPathIcon,
			onClick: () => reset(),
		},
		{
			label: "Voir les profils",
			icon: UserGroupIcon,
			onClick: () => navigateTo("/top/users"),
		},
	],
});
</script>
<template>
	<Section v-if="error">
		<p class="text-danger text-center">
			{{ error.message }}
		</p>
	</Section>
	<Section v-else-if="items.length === 0 && !pending">
		<EmptyData
			title="Aucune publication trouvée"
			message="Les publications populaires apparaîtront ici."
		/>
	</Section>
	<Section removePadding v-else>
		<PostList
			:posts="items"
			@post-click="(post: any) => navigateTo(`/posts/${post.id}`)"
			triggerPostVisit
		/>
	</Section>

	<div ref="sentinel" class="flex justify-center py-6 text-muted">
		<ArrowPathIcon
			v-if="loadingMore || pending"
			class="w-6 h-6 animate-spin"
		/>
		<p v-else-if="!hasNext" class="text-muted">
			Vous avez atteint la fin du classement.
		</p>
	</div>
</template>
