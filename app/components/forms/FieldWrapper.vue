<script setup lang="ts">
import type { ClassValue } from "vue";

const props = withDefaults(
	defineProps<{
		label?: string;
		required?: boolean;
		forId?: string;
		/** Messages d'erreur générés par le champ */
		messages?: string[];
		/** Affiche le slot #error (ou "Entrée invalide." par défaut) */
		showError?: boolean;
		labelClass?: ClassValue;
		size?: "small" | "medium" | "large";
		/** Sans retrait horizontal (champ sans boîte, ex. interrupteur) */
		flush?: boolean;
	}>(),
	{ size: "medium" },
);

const SIZES = {
	small: { inset: "px-3", stack: "gap-1" },
	medium: { inset: "px-4", stack: "gap-1.5" },
	large: { inset: "px-5", stack: "gap-2" },
} as const;

const sizes = computed(() => SIZES[props.size]);
// La bordure transparente compense celle de la boîte (1px)
const insetClass = computed(() =>
	props.flush ? "" : [sizes.value.inset, "border-x border-transparent"],
);
</script>

<template>
	<div class="flex min-w-0 flex-col text-sm" :class="sizes.stack">
		<label
			v-if="label"
			:for="forId"
			class="text-muted"
			:class="[insetClass, labelClass ?? 'text-xs']"
		>
			{{ label }} <span v-if="required" class="text-danger">*</span>
		</label>

		<slot />

		<div
			v-if="
				messages?.length ||
				showError ||
				$slots.indications ||
				$slots.counter
			"
			class="flex flex-wrap items-start justify-between gap-x-3 gap-y-1"
			:class="insetClass"
		>
			<div class="flex min-w-0 flex-1 flex-col" :class="sizes.stack">
				<p
					v-for="message in messages"
					:key="message"
					class="text-danger"
				>
					{{ message }}
				</p>
				<div v-if="showError" class="text-danger">
					<slot name="error">Entrée invalide.</slot>
				</div>
				<slot name="indications" />
			</div>

			<div v-if="$slots.counter" class="ml-auto shrink-0">
				<slot name="counter" />
			</div>
		</div>
	</div>
</template>
