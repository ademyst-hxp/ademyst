<script setup lang="ts">
import type { Account } from "~~/shared/models/accounts";
import type { InboxCounts } from "~~/shared/models/inbox";

import {
	ArrowRightStartOnRectangleIcon,
	Bars3BottomLeftIcon,
	BellIcon,
	Cog6ToothIcon,
	FireIcon,
} from "@heroicons/vue/24/outline";

import Logo from "~/assets/logo.svg";

import ProfileRow from "../elements/profile/ProfileRow.vue";

const { refresh, logout, session } = useAuthSession();
refresh();

const { $api } = useNuxtApp();

const { data: notifications, refresh: refreshNotifications } = useAsyncData(
	"notifications-count",
	async () => {
		const response = await $fetch<
			InboxCounts & { endpoints: { [key: string]: string } }
		>("/api/v1/inbox/count");
		return response;
	},
);

// Vérification du mail (penser à changer le système par la suite)
type AccountResponse = {
	status: "ok";
	data: Account;
};

const { data: account, refresh: refreshAccount } = await useAsyncData(
	"settings-account",
	async () => {
		return (await $api<AccountResponse>(`/account`)).data;
	},
);

const hasWarnings = computed(() => {
	if (account.value) {
		return account.value?.email && !account.value?.confirmedAt;
	}
});

const isMenuOpen = ref(false);
const isSwitchAccountMenuOpen = ref(false);

const path = computed(() => useRoute().path);

const sidebarItems = [
	{
		label: "Discover",
		icon: FireIcon,
		href: "/discover",
	},
	{
		label: "Écrire",
		icon: Bars3BottomLeftIcon,
		href: "/write",
	},
];
</script>
<template>
	<div class="flex items-center justify-start h-10">
		<Logo class="w-auto h-6" />
	</div>
	<div />
	<template v-if="session">
		<div class="flex flex-col gap-4">
			<RouterLink
				v-for="item in sidebarItems"
				:key="item.label"
				:to="item.href"
				class="group flex items-center gap-2"
			>
				<component :is="item.icon" class="w-8 h-8" />
				<span class="text-xl font-medium">{{ item.label }}</span>
			</RouterLink>
		</div>
		<div class="grow" />
		<div class="flex items-center gap-2 w-full">
			<ProfileRow :data="session.profile" />
			<div class="grow" />
			<RouterLink to="/settings" class="cursor-pointer">
				<Cog6ToothIcon class="w-8 h-8" />
			</RouterLink>
			<RouterLink to="/inbox" class="cursor-pointer">
				<BellIcon class="w-8 h-8" />
			</RouterLink>
			<span @click="logout" class="cursor-pointer">
				<ArrowRightStartOnRectangleIcon class="w-8 h-8" />
			</span>
		</div>
	</template>
	<div v-else class="flex flex-col gap-2">
		<h2 class="text-2xl font-bold font-title">
			Envie de rejoindre la commu ?
		</h2>
		<p>
			Un compte Ademyst est nécessaire pour interagir avec la communauté
			et utiliser la majorité des fonctionnalités. Ça prend 5 minutes.
		</p>
		<Button
			label="Créer un compte"
			variant="primary"
			:handler="() => navigateTo('/auth/signup')"
			class="mt-2"
		/>
	</div>
</template>
