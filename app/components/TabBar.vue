<script setup lang="ts">
withDefaults(
	defineProps<{
		modelValue: string;
		tabs: {
			label: string;
			value: string;
			icon?: Component;
		}[];
		removePadding?: boolean;
	}>(),
	{
		removePadding: false,
	},
);

const emit = defineEmits<{
	(e: "update:modelValue", value: string): void;
}>();
</script>
<template>
	<nav
		class="min-h-10 w-full overflow-x-auto"
		:class="{ 'px-4 sm:px-8': !removePadding }"
	>
		<ul class="flex justify-start gap-4 min-w-full w-max">
			<li
				class="cursor-pointer flex flex-col items-center gap-1 group"
				v-for="tab in tabs"
				:key="`tab-${tab.value}`"
				@click="$emit('update:modelValue', tab.value)"
				tabindex="0"
			>
				<div
					class="text-lg text-center font-medium"
					:class="
						modelValue == tab.value ? 'text-text' : 'text-muted'
					"
				>
					<component :is="tab.icon" v-if="tab.icon" class="w-5 h-5" />
					<span>{{ tab.label }}</span>
				</div>
				<div
					class="h-1 rounded-full transition-all duration-300"
					:class="
						modelValue == tab.value
							? 'bg-linear-to-r from-primary to-secondary w-3/3'
							: 'bg-muted w-0 group-hover:w-1/4'
					"
				></div>
			</li>
		</ul>
	</nav>
</template>
