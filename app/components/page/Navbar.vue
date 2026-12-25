<script setup lang="ts">
import type { Account } from "~~/shared/models/accounts";
import type { InboxCounts } from "~~/shared/models/inbox";

import {
	ArrowRightEndOnRectangleIcon,
	Cog6ToothIcon,
	UserIcon,
} from "@heroicons/vue/24/outline";
import {
	BellIcon,
	Cog6ToothIcon as Cog6ToothSolidIcon,
	FireIcon,
	MagnifyingGlassIcon,
	PaperAirplaneIcon,
	UserPlusIcon,
} from "@heroicons/vue/24/outline";
import Icon from "~/assets/icon.svg";

import Menu from "../Menu.vue";
import Avatar from "../elements/profile/Avatar.vue";
import SwitchAccountMenu from "./SwitchAccountMenu.vue";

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
</script>
<template>
	<RouterLink
		to="/inbox"
		class="flex items-center gap-1 rounded-full px-4 py-2 transition-colors duration-200 hover:text-primary"
		:class="path === '/inbox' ? 'bg-primary/15 text-primary' : ''"
	>
		<BellIcon class="w-7 h-7" />
		<span
			v-if="notifications?.unread || hasWarnings"
			class="relative -top-2.5 right-3.5 flex h-3 w-3 bg-primary rounded-full -mr-5.5"
			:aria-label="`${notifications?.unread || 0} notifications non lues`"
			:class="{
				'bg-warning animate-pulse': hasWarnings,
			}"
		/>
	</RouterLink>

	<RouterLink
		to="/write"
		class="flex items-center gap-1 rounded-full px-4 py-2 transition-colors duration-200 hover:text-primary"
		:class="path === '/write' ? 'bg-primary/15 text-primary' : ''"
	>
		<PaperAirplaneIcon class="w-7 h-7" />
	</RouterLink>

	<RouterLink
		to="/discover"
		class="flex items-center gap-1 rounded-full px-4 py-2 transition-colors duration-200 hover:text-primary"
		:class="path === '/discover' ? 'bg-primary/15 text-primary' : ''"
	>
		<FireIcon class="w-7 h-7" />
	</RouterLink>

	<RouterLink
		to="/settings"
		class="flex items-center gap-1 rounded-full px-4 py-2 transition-colors duration-200 hover:text-primary"
		:class="path === '/settings' ? 'bg-primary/15 text-primary' : ''"
	>
		<Cog6ToothSolidIcon class="w-7 h-7" />
	</RouterLink>

	<RouterLink
		v-if="session"
		:to="`/@${session.profile.name}`"
		class="flex items-center gap-1 transition-colors duration-200 hover:text-primary"
	>
		<Avatar
			:src="`/api/v1/users/${session.profile.name}/avatar.webp`"
			:color="path === `/@${session.profile.name}` ? undefined : null"
		/>
	</RouterLink>

	<RouterLink
		v-else
		to="/auth/login"
		class="flex items-center gap-1 rounded-full px-4 py-2 transition-colors duration-200 hover:text-primary"
	>
		<UserPlusIcon class="w-7 h-7" />
	</RouterLink>
</template>
