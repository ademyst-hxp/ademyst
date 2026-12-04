<script setup lang="ts">
import type { Post } from "~~/shared/models/interactions";
import type { ListPage } from "~/composables/usePaginatedList";

import { ArrowPathIcon } from "@heroicons/vue/24/outline";

import EmptyData from "~/components/layout/EmptyData.vue";
import PostBox from "~/components/interactions/Post.vue";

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
			content: "Découvrez les publications les plus populaires sur Ademyst.",
		},
		{
			name: "robots",
			content: "noindex, nofollow",
		},
	],
});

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

const { data, pending, error } = await useAsyncData(
	"top-posts",
	() => fetchPage(0),
);

watch(data, (page) => reset(page), { immediate: true });

const { sentinel, recheck } = useScrollSentinel(
	loadMore,
	() => hasNext.value,
);

watch(pending, (value) => {
	if (!value) nextTick(recheck);
});
</script>

<template>
	<div class="flex flex-col gap-4">
		<header class="flex flex-col items-center gap-3 text-center">
			<h1 class="text-3xl font-bold font-title">Classements</h1>
			<nav class="flex items-center justify-center gap-6">
				<RouterLink to="/top/posts" class="text-primary font-semibold">
					Publications
				</RouterLink>
				<RouterLink
					to="/top/users"
					class="text-muted hover:text-primary"
				>
					Profils
				</RouterLink>
			</nav>
		</header>

		<p v-if="error" class="text-danger text-center">
			{{ error.message }}
		</p>
		<EmptyData
			v-else-if="items.length === 0 && !pending"
			title="Aucune publication trouvée"
			message="Les publications populaires apparaîtront ici."
		/>
		<section v-else class="flex flex-col gap-2 overflow-visible">
			<PostBox
				v-for="post in items"
				:key="post.id"
				:data="post"
				triggerPostVisit
			/>
		</section>

		<div ref="sentinel" class="flex justify-center py-6 text-muted">
			<ArrowPathIcon
				v-if="loadingMore || pending"
				class="w-6 h-6 animate-spin"
			/>
			<p v-else-if="!hasNext" class="text-muted">
				Vous avez atteint la fin du classement.
			</p>
		</div>
	</div>
</template>
