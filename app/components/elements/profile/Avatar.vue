<script setup lang="ts">
import { useAvatarSize, type AvatarSize } from "./avatar-size";
import Ring from "./Ring.vue";

const props = withDefaults(
	defineProps<{
		src?: string;
		color?: string[] | string | null;
		size?: AvatarSize;
	}>(),
	{
		src: "/images/default_avatar.png",
		color: null,
		size: "md",
	},
);

const { resolveAvatarSize } = useAvatarSize();

const globalSize = computed<number>(() => resolveAvatarSize(props.size));

const globalGradient = computed<string[]>(() => {
	if (props.color == null) {
		return [];
	} else if (Array.isArray(props.color)) {
		return props.color;
	} else if (typeof props.color === "string") {
		return [props.color, props.color];
	} else {
		return [];
	}
});
</script>
<template>
	<Ring :size="globalSize" :gradient="globalGradient">
		<img :src="src" class="w-full h-full object-cover rounded-full" />
	</Ring>
</template>
