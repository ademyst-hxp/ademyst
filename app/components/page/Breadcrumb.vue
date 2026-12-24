<script setup lang="ts">
import { ChevronRightIcon } from "@heroicons/vue/24/outline";
const props = defineProps<{
	section: string;
	path: {
		label: string;
		href?: string;
	}[];
}>();
</script>
<template>
	<template v-for="(item, index) in path" :key="index">
		<RouterLink
			v-if="item.href"
			:to="item.href"
			class="styled-link not-hover:after:opacity-0!"
		>
			{{ item.label }}
		</RouterLink>
		<span v-else class="text-sm font-semibold">{{ item.label }}</span>
		<span
			v-if="index < path.length - 1"
			class="text-sm text-surface-text-muted"
		>
			<ChevronRightIcon class="w-4 h-4" />
		</span>
	</template>
</template>
