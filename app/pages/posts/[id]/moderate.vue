<script setup lang="ts">
import type { Post } from "~~/shared/models/interactions";
import type { PostReport } from "~~/shared/models/reports";

import Section from "~/components/page/Section.vue";

import Box from "~/components/base/Box.vue";
import FilterSelect from "~/components/forms/FilterSelect.vue";
import EmptyData from "~/components/page/EmptyData.vue";

import PostBox from "~/components/elements/posts/Post.vue";
import PostReportView from "~/components/elements/moderation/PostReport.vue";

import { ChevronLeftIcon } from "@heroicons/vue/24/outline";

const error = ref<string | null>(null);

const { $api } = useNuxtApp();
const { session, refresh } = useAuthSession();

const route = useRoute();
const postId = route.params.id as string;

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

const { data: reports } = await useAsyncData(
	`reports-${postId ?? "missing"}`,
	async () => {
		if (!postId) throw createError({ statusCode: 400 });

		return (
			await $api<{ reports: PostReport[] }>(
				`/moderation/posts/${encodeURIComponent(postId)}/reports`,
			)
		).reports;
	},
);

// Server-side filter. The unfiltered list above feeds the counter of the
// header, the filtered one is only fetched when a status is selected.
const REPORT_STATUS_OPTIONS = [
	{ label: "Tous", value: "" },
	{ label: "En attente", value: "pending" },
	{ label: "Traités", value: "reviewed" },
	{ label: "Rejetés", value: "rejected" },
];

const reportStatus = ref("");

const { data: filteredReports, pending: filteredReportsPending } =
	await useAsyncData(
		`reports-${postId ?? "missing"}-filtered`,
		async () => {
			if (!reportStatus.value) return null;

			return (
				await $api<{ reports: PostReport[] }>(
					`/moderation/posts/${encodeURIComponent(postId)}/reports`,
					{ query: { status: reportStatus.value } },
				)
			).reports;
		},
		{ watch: [reportStatus] },
	);

const visibleReports = computed(() =>
	reportStatus.value ? (filteredReports.value ?? []) : (reports.value ?? []),
);

const tab = ref<"post" | "reports" | "flags">("post");

const tabs = computed<{ label: string; value: string }[]>(() => {
	let _tabs = [
		{ label: "Publication", value: "post" },
		{ label: "Signalements", value: "reports" },
		{ label: "Flags", value: "flags" },
	];

	return _tabs;
});

/*****************/
const flagsPayload = ref({
	spam: post.value?.flags.spam || false,
	NFE: post.value?.flags.NFE || false,
	AI: post.value?.flags.AI || false,
	misinformation: post.value?.flags.misinformation || false,
	joke: post.value?.flags.joke || false,
	suspicious: post.value?.flags.suspicious || false,
});

const flagsPending = ref(false);
const flagsError = ref<string | null>(null);

const submitFlags = async () => {
	if (!postId) return;

	flagsPending.value = true;
	flagsError.value = null;

	try {
		const response = await $fetch(
			`/api/v1/moderation/posts/${encodeURIComponent(postId)}/flags`,
			{
				method: "PUT",
				body: flagsPayload.value,
			},
		);

		if (response) {
			await refresh();
			alert("Flags mis à jour avec succès !");
		}
	} catch (error: any) {
		flagsError.value = error?.message || "Erreur lors de la mise à jour des flags.";
	} finally {
		flagsPending.value = false;
	}
};

definePageMeta({
	title: "Modérer une publication | Ademyst",
	description: "Modérez une publication sur Ademyst.",
	layout: "default",
	middleware: ["auth", "moderation"],
});

useHead({
	title: `Modérer une publication | Ademyst`,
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
	title: "Modérer une publication",
	tabbar: {
		tabs: tabs.value,
		modelValue: tab,
		onUpdate: (value: string) => {
			tab.value = value as "post" | "reports" | "flags";
		},
	},
	canGoBack: true,
	back: {
		icon: ChevronLeftIcon,
		label: "Retour",
		onClick: () => {
			navigateTo(`/posts/${postId}`);
		},
	},
});
</script>
<template>
	<Section v-if="tab === 'post'" class="py-4">
		<PostBox v-if="post" :data="post" />
		<div
			v-if="post?.flags.reported"
			class="flex items-center gap-2 bg-danger/15 text-danger border border-danger/40 rounded-xl p-4"
		>
			<p class="text-sm font-semibold">
				Cette publication aété signalée de nombreuses fois.
			</p>
		</div>
		<div
			class="grid grid-cols-1 gap-2 sm:grid-cols-2 md:max-lg:grid-cols-3 xl:grid-cols-3"
		>
			<Box
				class="flex-0 -space-y-1 sm:max-md:col-span-2 lg:max-xl:col-span-2"
				scale="sm"
			>
				<span class="text-2xl font-bold">{{ post?.stats.score }}</span>
				<span
					v-if="(post?.stats.score ?? 0) > 100"
					class="text-primary font-semibold"
				>
					Hit Beam !
				</span>
				<span v-else class="text-muted">Score</span>
			</Box>
			<Box
				class="flex-0 -space-y-1"
				:class="
					(reports?.filter((r) => r.status == 'pending').length ??
					0 > 0)
						? 'shadow-xl shadow-warning/20'
						: ''
				"
				scale="sm"
			>
				<p class="text-2xl font-bold">
					<template
						v-if="
							reports?.filter((r) => r.status == 'pending')
								.length ?? 0 > 0
						"
					>
						<span class="font-extrabold text-warning">{{
							reports?.filter((r) => r.status == "pending")
								.length ?? 0
						}}</span>
						/
					</template>
					{{ reports?.length ?? 0 }}
				</p>
				<span class="text-muted">Signalements</span>
			</Box>
			<Box class="flex-0 -space-y-1" scale="sm">
				<span class="text-2xl font-bold">{{
					Object.values(post?.flags || {}).some((v) => v === true)
						? "Oui"
						: "Aucun"
				}}</span>
				<span class="text-muted">Flags</span>
			</Box>
		</div>
	</Section>

	<Section v-if="tab === 'reports'" class="py-4">
		<FilterSelect
			id="report-status"
			v-model="reportStatus"
			label="Statut"
			:options="REPORT_STATUS_OPTIONS"
		/>
		<EmptyData
			v-if="visibleReports.length === 0 && !filteredReportsPending"
			title="Aucun signalement"
			message="Il n'y a aucun signalement à traiter pour le moment."
			class="py-12"
		/>
		<PostReportView
			v-for="report in visibleReports"
			:key="report.id"
			:data="report"
			:editable="false"
			:handlable="true"
		/>
	</Section>

	<Section v-if="tab === 'flags'" class="py-4">
		<Input
			v-model="flagsPayload.NFE"
			label="Nudité, violence, contenu explicite ou choquant"
			type="checkbox"
			@enter="submitFlags"
		/>
		<Input
			v-model="flagsPayload.AI"
			label="Contenu généré partiellement ou totalement par une intelligence artificielle"
			type="checkbox"
			@enter="submitFlags"
		/>
		<Input v-model="flagsPayload.spam" label="Spam" type="checkbox" />
		<Input
			v-model="flagsPayload.misinformation"
			label="Désinformation"
			type="checkbox"
			@enter="submitFlags"
		/>
		<Input
			v-model="flagsPayload.joke"
			label="Blague ou contenu humoristique"
			type="checkbox"
			@enter="submitFlags"
		/>
		<Input
			v-model="flagsPayload.suspicious"
			label="Contenu suspect ou douteux"
			type="checkbox"
			@enter="submitFlags"
		/>
		<span v-if="flagsError" class="text-danger text-sm font-semibold">{{ flagsError }}</span>
		<span v-if="flagsPending">Mise à jour en cours...</span>
	</Section>
</template>
