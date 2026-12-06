<script setup lang="ts">
import type { Profile } from "~~/shared/models/profiles";
import type { ListPage } from "~/composables/usePaginatedList";

import { ArrowPathIcon } from "@heroicons/vue/24/outline";

import EmptyData from "~/components/layout/EmptyData.vue";
import ProfileBox from "~/components/profile/ProfileBox.vue";

definePageMeta({
	title: "Ademyst: Classement des profils",
	description: "Découvrez les profils les plus suivis sur Ademyst.",
	middleware: ["auth"],
});

useHead({
	title: "Ademyst: Classement des profils",
	meta: [
		{
			name: "description",
			content: "Découvrez les profils les plus suivis sur Ademyst.",
		},
		{
			name: "robots",
			content: "noindex, nofollow",
		},
	],
});

const { $api } = useNuxtApp();
const PAGE_SIZE = 20;

const fetchPage = async (offset: number): Promise<ListPage<Profile>> => {
	const response = await $api<{
		users: Profile[];
		next: number;
		hasNext: boolean;
	}>("/feed/top/users", {
		query: { limit: PAGE_SIZE, offset },
	});

	return {
		items: response.users,
		next: response.next,
		hasNext: response.hasNext,
	};
};

const { items, hasNext, loadingMore, reset, loadMore } =
	usePaginatedList<Profile>(fetchPage);

const { data, pending, error } = await useAsyncData(
	"top-users",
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
				<RouterLink
					to="/top/posts"
					class="text-muted hover:text-primary"
				>
					Publications
				</RouterLink>
				<RouterLink to="/top/users" class="text-primary font-semibold">
					Profils
				</RouterLink>
			</nav>
		</header>

		<p v-if="error" class="text-danger text-center">
			{{ error.message }}
		</p>
		<EmptyData
			v-else-if="items.length === 0 && !pending"
			title="Aucun profil trouvé"
			message="Les profils les plus suivis apparaîtront ici."
		/>
		<section
			v-else
			class="grid grid-cols-1 sm:grid-cols-2 gap-4"
		>
			<div
				v-for="profile in items"
				:key="profile.id"
				class="cursor-pointer"
				role="link"
				tabindex="0"
				@click="navigateTo('/@' + profile.name)"
				@keydown.enter="navigateTo('/@' + profile.name)"
				@keydown.space.prevent="navigateTo('/@' + profile.name)"
			>
				<ProfileBox
					:data="profile"
					layout="horizontal"
					class="w-full"
				/>
			</div>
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
