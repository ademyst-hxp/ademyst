<script setup lang="ts">
defineProps<{
	published: boolean;
}>();
</script>
<template>
	<span
		class="inline-flex shrink-0 items-center rounded-full border px-3 py-1 text-xs font-semibold"
		:class="
			published
				? 'bg-success/15 text-success-darkened border-success/30'
				: 'bg-warning/15 text-warning-darkened border-warning/30'
		"
	>
		{{ published ? "Publiée" : "Brouillon" }}
	</span>
</template>
