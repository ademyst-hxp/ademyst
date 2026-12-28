<script setup lang="ts">
import { computed } from "vue";

/**
 * Trou circulaire (transparent) découpé dans l'avatar, à la manière d'un
 * masque d'exclusion. Les nombres sont en px, les chaînes sont des longueurs
 * CSS (ex. "100%", "calc(100% - 4px)"). Origine : coin haut-gauche.
 */
export interface Cutout {
	x: number | string;
	y?: number | string;
	radius: number;
}

const props = defineProps<{
	cutout?: Cutout | null;
}>();

const toLength = (value: number | string) =>
	typeof value === "number" ? `${value}px` : value;

const maskImage = computed(() => {
	const cutout = props.cutout;
	if (!cutout) {
		return undefined;
	}

	const x = toLength(cutout.x);
	const y = toLength(cutout.y ?? "50%");
	const r = cutout.radius;

	// Transition de 1px centrée sur le rayon pour éviter un bord crénelé.
	return `radial-gradient(circle at ${x} ${y}, transparent ${Math.max(r - 0.5, 0)}px, #000 ${r + 0.5}px)`;
});
</script>
<template>
	<span
		class="inline-flex shrink-0 overflow-hidden rounded-full"
		:style="
			maskImage
				? { maskImage, WebkitMaskImage: maskImage }
				: undefined
		"
	>
		<slot />
	</span>
</template>
