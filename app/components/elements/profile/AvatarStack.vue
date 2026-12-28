<script setup lang="ts">
import Avatar from "./Avatar.vue";
import { useAvatarSize, type AvatarSize } from "./avatar-size";
import WrappedAvatar from "./WrappedAvatar.vue";

interface AvatarItem {
	src?: string;
	color?: string[] | string | null;
	size?: AvatarSize;
}

const props = withDefaults(
	defineProps<{
		avatars?: AvatarItem[];
		/** Recouvrement entre deux avatars successifs (px). */
		overlap?: number;
		/** Espace transparent autour de chaque avatar qui en recouvre un autre (px). */
		gap?: number;
	}>(),
	{
		avatars: () => [],
		overlap: 12,
		gap: 4,
	},
);

const { resolveAvatarSize } = useAvatarSize();

// Chaque avatar est recouvert par le suivant : on y perce un trou centré sur
// celui-ci (même centre vertical grâce à `items-center`), de rayon = rayon du
// suivant + gap.
const items = computed(() => {
	const sizes = props.avatars.map((avatar) => resolveAvatarSize(avatar.size));

	return props.avatars.map((avatar, index) => {
		const size = sizes[index]!;
		const next = sizes[index + 1];

		return {
			avatar,
			style: index > 0 ? { marginLeft: `-${props.overlap}px` } : undefined,
			cutout:
				next == null
					? null
					: {
							x: size - props.overlap + next / 2,
							radius: next / 2 + props.gap,
						},
		};
	});
});
</script>
<template>
	<div class="flex items-center">
		<WrappedAvatar
			v-for="(item, index) in items"
			:key="index"
			:style="item.style"
			:cutout="item.cutout"
		>
			<Avatar
				:src="item.avatar.src"
				:color="item.avatar.color"
				:size="item.avatar.size"
			/>
		</WrappedAvatar>
	</div>
</template>
