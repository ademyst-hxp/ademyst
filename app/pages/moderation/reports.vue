<script setup lang="ts">
import type { ReportsTab } from "~/composables/useModeration";

import Header from "~/components/page/Header.vue";
import Section from "~/components/page/Section.vue";

import PostReportBox from "~/components/elements/moderation/PostReport.vue";
import ProfileReportBox from "~/components/elements/moderation/ProfileReport.vue";

import EmptyData from "~/components/page/EmptyData.vue";

import { ArrowPathIcon, ChevronLeftIcon } from "@heroicons/vue/24/outline";

const { $api } = useNuxtApp();

const { session, refresh: refreshSession } = useAuthSession();
const {
	whispers: whispersReports,
	posts: postsReports,
	users: usersReports,
	loading,
	loadingMore,
	refresh,
	loadTab,
	loadMore,
	hasMore,
} = useReports();

const tab = ref<ReportsTab>("users");

const refreshReports = () => refresh(tab.value);

await refreshSession();

const profile = session.value?.profile;

if (!profile) {
	await navigateTo("/auth/login");
}

// Fetched once on the server and reused from the payload when hydrating,
// instead of running again in the browser.
await useAsyncData("moderation-reports", async () => {
	await refreshReports();

	return true;
});

watch(tab, (value) => loadTab(value));

// Infinite scroll: when the sentinel at the bottom of the feed gets close to
// the viewport, the next page of the current tab is requested.
const { sentinel, recheck } = useScrollSentinel(
	() => loadMore(tab.value),
	() => hasMore(tab.value),
);

// A page requested while the feed was loading is skipped: once the loading
// is over, check again whether the sentinel is still on screen.
watch(loading, (value) => {
	if (!value) recheck();
});

definePageMeta({
	title: "Ademyst: Modération",
	description: "Panel de modération pour les modérateurs d'Ademyst.",
	middleware: ["auth", "moderation"],
});

useHead({
	title: "Ademyst: Modération",
	meta: [
		{
			name: "viewport",
			content: "width=device-width, initial-scale=1.0",
		},
		{
			name: "robots",
			content: "noindex, nofollow",
		},
	],
});

usePage({
	title: "Espace Modération",
	actions: [
		{
			icon: ArrowPathIcon,
			label: "Rafraîchir",
			onClick: () => refreshReports(),
		},
	],
	canGoBack: false,
	tabbar: {
		tabs: [
			{ label: "Profils", value: "users" },
			{ label: "Publications", value: "posts" },
			{ label: "Pensées", value: "whispers" },
		],
		modelValue: tab.value,
		onUpdate: (value: string) => {
			tab.value = value as ReportsTab;
		},
	},
});
</script>
<template>
	<Header>
		<h1 class="text-3xl font-bold font-title">Espace Modération</h1>
	</Header>

	<Section v-if="tab === 'users'">
		<EmptyData
			v-if="usersReports.length === 0 && !loading"
			title="Aucun signalement de profil"
			message="Il n'y a aucun signalement de profil à traiter pour le moment."
		/>
		<ProfileReportBox
			v-else-if="usersReports.length > 0"
			v-for="report in usersReports"
			:key="report.id"
			:data="report"
			handlable
		/>
	</Section>

	<Section v-if="tab === 'posts'">
		<EmptyData
			v-if="postsReports.length === 0 && !loading"
			title="Aucun signalement de publication"
			message="Il n'y a aucun signalement de publication à traiter pour le moment."
		/>
		<PostReportBox
			v-else-if="postsReports.length > 0"
			v-for="report in postsReports"
			:key="report.id"
			:data="report"
			handlable
		/>
	</Section>

	<!-- Pagination sentinel -->
	<div ref="sentinel" class="flex justify-center py-6 text-muted">
		<ArrowPathIcon
			v-if="loadingMore || loading"
			class="w-6 h-6 animate-spin"
		/>
		<p v-else-if="!hasMore(tab)" class="text-sm">
			Vous avez tout vu pour le moment.
		</p>
	</div>
</template>
