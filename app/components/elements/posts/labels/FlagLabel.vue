<script lang="ts" setup>
const props = defineProps<{
	label: string;
	icon: Component;
	variant?: "success" | "warning" | "danger" | "like" | "friendship" | "ai";
}>();
</script>
<template>
	<span
		class="inline-flex items-center gap-0.5 text-sm font-medium border rounded-full pl-1.5 pr-2 py-0.5"
		:class="{
			'bg-success/15 border-success/20 text-success':
				props.variant === 'success',
			'bg-warning/15 border-warning/20 text-warning':
				props.variant === 'warning',
			'bg-danger/15 border-danger/20 text-danger':
				props.variant === 'danger',
			'bg-like/15 border-like/20 text-like': props.variant === 'like',
			'bg-friendship/15 border-friendship/20 text-friendship':
				props.variant === 'friendship',
			'bg-ai/15 border-ai/20 text-ai': props.variant === 'ai',
		}"
	>
		<component :is="props.icon" class="w-4 h-4" />
		<span class="truncate line-clamp-1">
			{{ props.label }}
		</span>
	</span>
</template>
