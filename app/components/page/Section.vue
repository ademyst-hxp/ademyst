<script setup lang="ts">
const props = withDefaults(
	defineProps<{
		title?: string;
		mode?: "ghost" | "box" | "area";
		removePadding?: boolean;
	}>(),
	{
		mode: "area",
		removePadding: false,
	},
);
</script>
<template>
	<section
		class="flex flex-col gap-4"
		:class="{
			'bg-surface text-surface-text border border-surface-border rounded-3xl px-4':
				mode === 'box',
			'bg-ghost text-ghost-text border border-ghost-border rounded-3xl px-4':
				mode === 'ghost',
			'px-4 sm:px-8': !removePadding && mode === 'area',
			'mx-4 sm:mx-8': !removePadding && mode !== 'area',
		}"
	>
		<slot />
	</section>
</template>
