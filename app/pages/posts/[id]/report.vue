<script setup lang="ts">
import type { Post } from "~~/shared/models/interactions";
import type { PostReport } from "~~/shared/models/reports";

import { FlagIcon, ChevronLeftIcon } from "@heroicons/vue/24/outline";

import Header from "~/components/page/Header.vue";
import Section from "~/components/page/Section.vue";

import PostBox from "~/components/elements/posts/Post.vue";
import PostReportBox from "~/components/elements/moderation/PostReport.vue";

const error = ref<string | null>(null);

const { $api } = useNuxtApp();
const { session, refresh } = useAuthSession();

const route = useRoute();
const postId = route.params.id as string;

// Fired concurrently rather than awaited one-by-one: each hits its own
// SSR API route (own auth check, own DB round trip), so sequencing them
// serialized three independent network round trips into one long chain.
const refreshPromise = refresh();

const postAsyncData = useAsyncData<Post | null>(
	`post-${postId}`,
	async () => {
		try {
			const response = await $api<{ status: string; data: Post }>(
				`/posts/${postId}`,
			);
			return response.data;
		} catch (e: any) {
			error.value = e.message || "Erreur lors du chargement du post.";
			return null;
		}
	},
	{ default: () => null },
);

await Promise.all([refreshPromise, postAsyncData]);

const { data: post, pending: postPending } = postAsyncData;

if (!session.value) {
	navigateTo("/auth/login");
}

/*********************/

const newReport = ref<PostReport>(
	(() => {
		const _report = emptyPostReport();
		if (post.value) _report.reportedPost = post.value;
		return _report;
	})(),
);

watch(post, (value) => {
	if (value) {
		newReport.value.reportedPost = value;
	}
});

const submitReport = async () => {
	if (!post.value) return;

	const response = await $api<PostReport>(
		`/posts/${encodeURIComponent(post.value.id)}/report`,
		{
			method: "POST",
			body: newReport.value,
		},
	);

	if (response) {
		newReport.value = response;
	}
};

definePageMeta({
	title: "Signaler une publication | Ademyst",
	description: "Signalez une publication sur Ademyst.",
	layout: "default",
	middleware: ["auth"],
});

useHead({
	title: `Signaler une publication | Ademyst`,
	meta: [
		{
			name: "description",
			content: `Signaler la publication de ${post.value?.profile?.displayName || "@" + post.value?.profile?.name || "@ghost"} sur Ademyst.`,
		},
		{
			name: "keywords",
			content: "Beam, Ademyst, Discover",
		},
		{
			name: "author",
			content:
				post.value?.profile?.displayName ||
				"@" + post.value?.profile?.name ||
				"@ghost",
		},
		{
			name: "viewport",
			content: "width=device-width, initial-scale=1.0",
		},
	],
});

usePage({
	title: "Signaler une publication",
	canGoBack: true,
	back: {
		icon: ChevronLeftIcon,
		label: "Retour",
		onClick: () => navigateTo(`/posts/${postId}`),
	},
});
</script>
<template>
	<Header>
		<PostBox v-if="post" :data="post" />
		<template v-else-if="!postPending">
			<h1 class="text-2xl font-bold font-title">
				Publication introuvable
			</h1>
			<p>La publication que vous recherchez n'existe pas.</p>
		</template>
	</Header>

	<Section>
		<PostReportBox :key="newReport.id" :data="newReport" :editable="true">
			<template #edit-actions>
				<Button
					label="Signaler"
					:icon="FlagIcon"
					variant="danger"
					:handler="submitReport"
				/>
			</template>
		</PostReportBox>
	</Section>
</template>
