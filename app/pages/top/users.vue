<script setup lang="ts">
import type { Profile } from "~~/shared/models/profiles";
import type { ListPage } from "~/composables/usePaginatedList";

import { ArrowPathIcon, TrophyIcon } from "@heroicons/vue/24/outline";

import Section from "~/components/page/Section.vue";

import EmptyData from "~/components/page/EmptyData.vue";
import ProfileBox from "~/components/elements/profile/ProfileBox.vue";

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

const { data, pending, error } = await useAsyncData("top-users", () =>
	fetchPage(0),
);

watch(data, (page) => reset(page), { immediate: true });

const { sentinel, recheck } = useScrollSentinel(loadMore, () => hasNext.value);

watch(pending, (value) => {
	if (!value) nextTick(recheck);
});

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

usePage({
	title: "Top des profils",
	canGoBack: true,
	actions: [
		{
			label: "Actualiser",
			icon: ArrowPathIcon,
			onClick: () => reset(),
		},
		{
			label: "Voir les publications",
			icon: TrophyIcon,
			onClick: () => navigateTo("/top/posts"),
		},
	],
});
</script>
<template>
	<Section>
		<template v-if="error">
			<p class="text-danger text-center">
				{{ error.message }}
			</p>
		</template>
		<template v-else-if="items.length === 0 && !pending">
			<EmptyData
				title="Aucun profil trouvé"
				message="Les profils les plus suivis apparaîtront ici."
			/>
		</template>
		<template v-else-if="items.length > 0">
			<div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
			</div>
		</template>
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
