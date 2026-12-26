<script setup lang="ts">
const props = withDefaults(
	defineProps<{
		title?: string;
		mode?: "ghost" | "box" | "area";
		removePadding?: boolean;
	}>(),
	{
		mode: "ghost",
		removePadding: false,
	},
);
</script>
<template>
	<header
		class="flex flex-col gap-4"
		:class="{
			'bg-surface text-surface-text border border-surface-border rounded-3xl px-4':
				mode === 'box',
			'text-surface-text border border-surface-border rounded-2xl px-4':
				mode === 'area',
			'px-4 sm:px-8': !removePadding && mode === 'ghost',
			'mx-4 sm:mx-8': !removePadding && mode !== 'ghost',
		}"
	>
		<slot />
	</header>
</template>
