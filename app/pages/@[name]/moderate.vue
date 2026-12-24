<script setup lang="ts">
import type { Post } from "~~/shared/models/interactions";
import type { Profile } from "~~/shared/models/profiles";
import type { ProfileReport } from "~~/shared/models/reports";
import type { Sanction } from "~~/shared/models/sanctions";
import type { Badge } from "~~/shared/models/shop";
import { LEVELS } from "~~/shared/consts/labels";

import { ChevronLeftIcon } from "@heroicons/vue/24/solid";

import Box from "~/components/base/Box.vue";
import Section from "~/components/page/Section.vue";
import FilterSelect from "~/components/forms/FilterSelect.vue";
import ProfileReportView from "~/components/elements/moderation/ProfileReport.vue";
import SanctionView from "~/components/elements/moderation/Sanction.vue";
import BadgeInfo from "~/components/elements/profile/BadgeInfo.vue";

type ProfileResponse = {
	status: "ok";
	profile: Profile;
};

const route = useRoute();
const { $api } = useNuxtApp();

definePageMeta({
	layout: "default",
	middleware: ["auth", "moderation"],
});

const name = computed(() => {
	const raw = route.params.name;
	return Array.isArray(raw) ? raw[0] : raw;
});

const requestKey = computed(() => `profile-${name.value ?? "missing"}`);
// Not `posts-<name>`: the profile page caches another shape under that key.
const postsRequestKey = computed(
	() => `posts-count-${name.value ?? "missing"}`,
);

const { data, pending } = await useAsyncData(requestKey, async () => {
	if (!name.value) throw createError({ statusCode: 400 });

	return $api<ProfileResponse>(`/users/${encodeURIComponent(name.value)}`);
});

// Only used for the "Publications" counter: one page of 100 is enough, a "+"
// is displayed when there are more.
const { data: postsPage } = await useAsyncData(postsRequestKey, async () => {
	if (!name.value) throw createError({ statusCode: 400 });

	const response = await $api<{ posts: Post[]; hasNext: boolean }>(
		`/users/${encodeURIComponent(name.value)}/posts`,
		{ query: { limit: 100 } },
	);

	return { count: response.posts.length, hasNext: response.hasNext };
});

const { data: sanctions } =
	(await useAsyncData<Sanction[]>(
		`sanctions-${name.value ?? "missing"}`,
		async () => {
			if (!name.value) throw createError({ statusCode: 400 });

			return (
				(
					await $api<{ data: Sanction[] }>(
						`/moderation/users/${encodeURIComponent(data.value?.profile?.id || "")}/sanctions`,
					)
				).data! || []
			);
		},
	)) || [];

const { data: reports } = await useAsyncData(
	`reports-${name.value ?? "missing"}`,
	async () => {
		if (!name.value) throw createError({ statusCode: 400 });

		return (
			await $api<{ reports: ProfileReport[] }>(
				`/moderation/users/${encodeURIComponent(data.value?.profile?.id || "")}/reports`,
			)
		).reports;
	},
);

/**********/
// Server-side filters. The unfiltered lists above feed the counters of the
// overview, the filtered ones are only fetched when a filter is selected.
const REPORT_STATUS_OPTIONS = [
	{ label: "Tous", value: "" },
	{ label: "En attente", value: "pending" },
	{ label: "Traités", value: "reviewed" },
	{ label: "Rejetés", value: "rejected" },
];

const SANCTION_STATE_OPTIONS = [
	{ label: "Toutes", value: "" },
	{ label: "Actives", value: "true" },
	{ label: "Expirées", value: "false" },
];

const reportStatus = ref("");
const sanctionState = ref("");

const { data: filteredReports, pending: filteredReportsPending } =
	await useAsyncData(
		`reports-${name.value ?? "missing"}-filtered`,
		async () => {
			if (!reportStatus.value) return null;

			return (
				await $api<{ reports: ProfileReport[] }>(
					`/moderation/users/${encodeURIComponent(data.value?.profile?.id || "")}/reports`,
					{ query: { status: reportStatus.value } },
				)
			).reports;
		},
		{ watch: [reportStatus] },
	);

const { data: filteredSanctions, pending: filteredSanctionsPending } =
	await useAsyncData(
		`sanctions-${name.value ?? "missing"}-filtered`,
		async () => {
			if (!sanctionState.value) return null;

			return (
				await $api<{ data: Sanction[] }>(
					`/moderation/users/${encodeURIComponent(data.value?.profile?.id || "")}/sanctions`,
					{ query: { active: sanctionState.value } },
				)
			).data;
		},
		{ watch: [sanctionState] },
	);

const visibleReports = computed(() =>
	reportStatus.value ? (filteredReports.value ?? []) : (reports.value ?? []),
);

const visibleSanctions = computed(() =>
	sanctionState.value
		? (filteredSanctions.value ?? [])
		: (sanctions.value ?? []),
);

const profile = computed<Profile | null>(() => data.value?.profile ?? null);
const stats = computed(
	() => profile.value?.stats ?? { following: 0, followers: 0 },
);

const levelLabel = computed(() => {
	if (!profile.value) return "Inconnu";

	const level = profile.value.level;
	return level in LEVELS
		? LEVELS[level as keyof typeof LEVELS].label
		: "Inconnu";
});

const tab = ref<
	"overview" | "reports" | "warnings" | "sanctions" | "new_sanction"
>("overview");

const tabs = ref<{ label: string; value: string }[]>([
	{ label: "Aperçu", value: "overview" },
	{ label: "Signalements", value: "reports" },
	{ label: "Avertissements", value: "warnings" },
	{ label: "Sanctions", value: "sanctions" },
]);

/**********/
const newSanction = ref<Sanction>(
	(() => {
		const _sanction = emptySanction();
		return _sanction;
	})(),
);

const submitNewSanction = async () => {
	if (!data.value?.profile) return;

	try {
		await $api<Sanction>(
			`/moderation/users/${encodeURIComponent(data.value.profile.id)}/sanctions/create`,
			{
				method: "POST",
				body: newSanction.value,
			},
		);
	} catch (error) {
		console.error(error);
		throw error;
	}
};

useHead({
	title: `Modération de ${profile.value?.displayName ?? profile.value?.name ?? "Ghost"} | Ademyst`,
	meta: [
		{
			name: "description",
			content: `Modération du profil de ${profile.value?.displayName ?? profile.value?.name ?? "Ghost"}.`,
		},
	],
});

usePage({
	title: `Modération de ${profile.value?.displayName ?? profile.value?.name ?? "Ghost"}`,
	canGoBack: true,
	back: {
		label: "Retour au profil",
		icon: ChevronLeftIcon,
		onClick: () => navigateTo(`/@${profile.value?.name ?? ""}`),
	},
	tabbar: {
		tabs: tabs.value,
		modelValue: tab.value,
		onUpdate: (newValue: string) => {
			tab.value = newValue as typeof tab.value;
		},
	},
});

const focusedBadge = ref<Badge | null>(null);
</script>
<template>
	<Section v-if="tab === 'overview'">
		<h2 class="text-2xl font-bold font-title">Aperçu</h2>
		<div
			class="grid grid-cols-1 gap-2 sm:grid-cols-2 md:max-lg:grid-cols-3 xl:grid-cols-3"
		>
			<Box
				class="flex-0 -space-y-1 sm:max-md:col-span-2 lg:max-xl:col-span-2"
				scale="sm"
			>
				<span class="text-2xl font-bold">{{ levelLabel }}</span>
				<span class="text-muted">Niveau</span>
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
					sanctions?.length ?? 0
				}}</span>
				<span class="text-muted">Sanctions & Avert.</span>
			</Box>
		</div>
	</Section>

	<Section v-if="tab === 'reports'">
		<h2 class="text-2xl font-bold font-title">Signalements</h2>
		<FilterSelect
			id="report-status"
			v-model="reportStatus"
			label="Statut"
			:options="REPORT_STATUS_OPTIONS"
		/>
		<EmptyData
			v-if="!visibleReports.length && !filteredReportsPending"
			title="Aucun signalement trouvé"
			:message="
				reportStatus
					? 'Aucun signalement avec ce statut pour cet utilisateur.'
					: 'Cet utilisateur n\'a pas été signalé.'
			"
		/>
		<div v-else class="flex flex-col gap-2">
			<ProfileReportView
				v-for="report in visibleReports"
				:key="report.id"
				:data="report"
				:editable="false"
				:handlable="true"
			/>
		</div>
	</Section>

	<Section v-if="tab === 'sanctions'">
		<div class="flex items-center">
			<h2 class="text-2xl font-bold font-title">Sanctions</h2>
			<div class="grow"></div>
			<Button
				:handler="() => (tab = 'new_sanction')"
				label="Nouvelle sanction"
				size="small"
			/>
		</div>
		<FilterSelect
			id="sanction-state"
			v-model="sanctionState"
			label="Statut"
			:options="SANCTION_STATE_OPTIONS"
		/>
		<EmptyData
			v-if="
				visibleSanctions.filter((s) => s.type != 'warning').length ===
					0 && !filteredSanctionsPending
			"
			title="Aucune sanction trouvée"
			message="Cet utilisateur n'a pas de sanctions."
		/>
		<div v-else class="flex flex-col gap-2">
			<SanctionView
				v-for="sanction in visibleSanctions.filter(
					(s) => s.type != 'warning',
				)"
				:key="sanction.id"
				:data="sanction"
			/>
		</div>
	</Section>

	<Section v-if="tab === 'warnings'">
		<h2 class="text-2xl font-bold font-title">Avertissements</h2>
		<FilterSelect
			id="warning-state"
			v-model="sanctionState"
			label="Statut"
			:options="SANCTION_STATE_OPTIONS"
		/>
		<EmptyData
			v-if="
				visibleSanctions.filter((s) => s.type == 'warning').length ===
					0 && !filteredSanctionsPending
			"
			title="Aucun avertissement trouvé"
			message="Cet utilisateur n'a pas d'avertissements."
		/>
		<SanctionView
			v-for="sanction in visibleSanctions.filter(
				(s) => s.type == 'warning',
			)"
			:key="sanction.id"
			:data="sanction"
		/>
	</Section>

	<Section v-if="tab === 'new_sanction'">
		<h2 class="text-2xl font-bold font-title">Nouvelle sanction</h2>
		<Box>
			<form class="flex flex-col gap-4" @submit.prevent="() => {}">
				<div class="flex flex-col gap-1">
					<label for="type" class="font-semibold"
						>Type de sanction</label
					>
					<select
						id="type"
						v-model="newSanction.type"
						class="bg-surface text-surface-text border border-surface-border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
					>
						<option value="warning">Avertissement</option>
						<option value="shadow_ban">Shadow Ban</option>
						<option value="mute">Restriction</option>
						<option value="ban">Suspension</option>
					</select>
				</div>
				<Input
					v-model="newSanction.reason"
					label="Raison"
					placeholder="Raison de la sanction"
					required
				/>
				<Input
					v-model="newSanction.details"
					type="textarea"
					label="Détails"
					placeholder="Détails de la sanction"
					required
				/>
				<Input
					v-model="newSanction.expiresAt"
					label="Date d'expiration"
					placeholder="Date d'expiration de la sanction"
					type="datetime-local"
				/>
				<Button
					type="submit"
					label="Créer la sanction"
					size="medium"
					:handler="submitNewSanction"
				/>
			</form>
		</Box>
	</Section>

	<BadgeInfo
		v-if="focusedBadge"
		:badge="focusedBadge"
		@close="focusedBadge = null"
	/>
</template>
