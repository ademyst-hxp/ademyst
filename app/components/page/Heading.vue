<script setup lang="ts">
defineProps<{
	level: 1 | 2 | 3 | 4 | 5 | 6;
}>();
</script>
<template>
	<component
		:is="`h${level}`"
		:class="{
			'text-4xl font-bold font-title': level === 1,
			'text-2xl font-semibold font-title': level === 2,
			'text-xl font-semibold font-title': level === 3,
			'text-lg font-medium': level === 4,
			'text-base font-medium': level === 5,
			'text-sm font-medium': level === 6,
		}"
	>
		<slot />
	</component>
</template>
