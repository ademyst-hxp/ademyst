<script setup lang="ts">
const props = withDefaults(
	defineProps<{
		title?: string;
		main?: "session" | null;
		actions?: {
			icon: Component;
			label?: string;
			selected?: boolean;
			onClick: () => void;
		}[];
		back?: {
			icon: Component;
			label?: string;
			onClick: () => void;
		};
		canGoBack?: boolean;
	}>(),
	{
		main: null,
		canGoBack: false,
	},
);

// Récupération de la session pour l'affichage du bouton de connexion
const { session, refresh: refreshSession } = useAuthSession();
await refreshSession();

import ProfileRow from "~/components/elements/profile/ProfileRow.vue";

import { ChevronLeftIcon } from "@heroicons/vue/24/outline";

const loading = ref<(() => void)[]>([]);

const handleActionClick = async (action: {
	icon: Component;
	label?: string;
	onClick: () => void;
}) => {
	if (loading.value.includes(action.onClick)) return;

	loading.value.push(action.onClick ?? "");

	try {
		await action.onClick();
	} finally {
		loading.value = loading.value.filter((fn) => fn !== action.onClick);
	}
};

const isBackAvailable = computed(
	() => props.canGoBack && useRouter().options.history.state.back,
);
</script>
<template>
	<component
		v-if="back || isBackAvailable"
		:is="back?.icon || ChevronLeftIcon"
		class="opacity-75 w-8 h-8 mr-2 cursor-pointer duration-150 hover:opacity-100"
		@click="() => (back?.onClick || useRouter().back)()"
	/>
	<h1 v-if="title && main === null" class="text-2xl font-bold font-title">
		{{ title }}
	</h1>
	<div v-if="main === 'session'" class="flex items-center gap-2">
		<ProfileRow v-if="session" :data="session.profile" />
	</div>
	<div
		v-if="actions?.length"
		class="grow flex items-center justify-end gap-4"
	>
		<div
			v-for="action in actions"
			@click="handleActionClick(action)"
			:aria-label="action.label"
			class="cursor-pointer"
			:class="{ 'animate-pulse': loading.includes(action.onClick) }"
		>
			<component :is="action.icon" class="w-6 h-6" />
		</div>
	</div>
</template>
