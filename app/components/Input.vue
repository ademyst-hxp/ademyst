<script setup lang="ts">
import type { Component, ClassValue } from "vue";
import {
	ClipboardDocumentCheckIcon,
	ClipboardDocumentIcon,
	EyeIcon,
	EyeSlashIcon,
} from "@heroicons/vue/24/outline";

import type { TextareaAction, TextareaToolId } from "~/utils/textarea";
import { describeAccept } from "~/utils/fileAccept";

import CharCounter from "~/components/forms/CharCounter.vue";
import FieldWrapper from "~/components/forms/FieldWrapper.vue";
import InputFile from "~/components/forms/InputFile.vue";
import RichTextarea from "~/components/forms/Textarea.vue";

type InputValue = string | number | boolean | Date | File | null;

// Les attributs sont répartis à la main : class/style sur la racine, le reste sur le contrôle
defineOptions({ inheritAttrs: false });

const props = withDefaults(
	defineProps<{
		label?: string;
		icon?: Component;
		modelValue?: InputValue;
		type?: string;
		size?: "small" | "medium" | "large";
		placeholder?: string;
		validate?: RegExp;
		disabled?: boolean;
		readonly?: boolean;
		invalid?: boolean;
		required?: boolean;
		accept?: string;
		/** Bornes d'un champ numérique */
		min?: number;
		max?: number;
		/** Bornes de longueur d'un champ texte (affichent un compteur) */
		minLength?: number;
		maxLength?: number;
		/** type="textarea" uniquement : barre d'outils Markdown + actions */
		rich?: boolean;
		actions?: TextareaAction[];
		tools?: TextareaToolId[];
		/** Copier dans le presse-papiers */
		copy?: boolean;
		/** Classes ajoutées à la boîte, au contrôle natif et au libellé */
		fieldClass?: ClassValue;
		inputClass?: ClassValue;
		labelClass?: ClassValue;
	}>(),
	{
		modelValue: "",
		type: "text",
		size: "medium",
		placeholder: "",
		disabled: false,
		readonly: false,
		invalid: false,
		required: false,
		min: undefined,
		max: undefined,
		minLength: undefined,
		maxLength: undefined,
		rich: false,
		actions: () => [],
		tools: undefined,
		copy: false,
	},
);

const emit = defineEmits<{
	(e: "update:modelValue", value: InputValue): void;
	(e: "focus", event: FocusEvent): void;
	(e: "blur", event: FocusEvent): void;
	(e: "enter", value: string): void;
	(e: "copy", value: string): void;
}>();

const slots = useSlots();
const generatedId = useId();
const attrs = useAttrs();
const fieldId = computed(() => (attrs.id as string | undefined) ?? generatedId);
const rootAttrs = computed(() => ({
	class: attrs.class,
	style: attrs.style as string,
}));
const controlAttrs = computed(() => {
	const { class: _class, style: _style, id: _id, ...rest } = attrs;
	return rest;
});

/* -------------------------------------------------------------------------- */
/*  État et validation                                                        */
/* -------------------------------------------------------------------------- */

const COUNTABLE_TYPES = new Set([
	"text",
	"password",
	"email",
	"url",
	"tel",
	"search",
	"textarea",
]);

const focused = ref(false);
const valid = ref(true);
const success = ref(false);
const missing = ref(false);
const rejectedFile = ref(false);
const isPwdVisible = ref(false);
/** Saisie que le navigateur ne sait pas lire (ex. "12e" dans un nombre) */
const badInput = ref(false);

const isTextarea = computed(() => props.type === "textarea");

const hasValue = computed(() => {
	const value = props.modelValue;
	return (
		value !== null && value !== undefined && value !== "" && value !== false
	);
});

const textValue = computed(() =>
	typeof props.modelValue === "string" || typeof props.modelValue === "number"
		? String(props.modelValue)
		: "",
);

const DATE_TYPES = new Set(["date", "datetime-local", "month", "time"]);
// Mémorise que le parent travaille avec des Date, même après avoir vidé le champ
const usesDate = ref(props.modelValue instanceof Date);
watch(
	() => props.modelValue,
	(value) => {
		if (value instanceof Date) usesDate.value = true;
		else if (typeof value === "string" && value) usesDate.value = false;
	},
);

const formatDate = (date: Date) => {
	if (isNaN(date.getTime())) return "";
	const pad = (n: number, size = 2) => String(n).padStart(size, "0");
	const month = `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}`;
	const day = `${month}-${pad(date.getDate())}`;
	const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
	if (props.type === "month") return month;
	if (props.type === "time") return time;
	return props.type === "datetime-local" ? `${day}T${time}` : day;
};

const parseDate = (text: string): Date | null => {
	if (!text) return null;
	if (props.type === "time") {
		const [h = 0, m = 0] = text.split(":").map(Number);
		const date =
			props.modelValue instanceof Date
				? new Date(props.modelValue)
				: new Date();
		date.setHours(h, m, 0, 0);
		return date;
	}
	// Heure locale (new Date("2026-01-01") serait interprétée en UTC)
	if (props.type === "date") return new Date(`${text}T00:00`);
	if (props.type === "month") return new Date(`${text}-01T00:00`);
	return new Date(text);
};

const inputValue = computed(() => {
	const value = props.modelValue;
	if (value instanceof Date) return formatDate(value);
	return typeof value === "string" || typeof value === "number" ? value : "";
});

const isNumeric = computed(
	() => props.type === "number" || props.type === "range",
);

const hasLimits = computed(
	() =>
		COUNTABLE_TYPES.has(props.type) &&
		(props.minLength !== undefined || props.maxLength !== undefined),
);

const counter = useTextCounter(
	() => textValue.value.length,
	() => ({ min: props.minLength, max: props.maxLength }),
);

const rangeMessage = computed(() => {
	if (props.type !== "number" || !hasValue.value) return null;

	const value = Number(props.modelValue);
	if (isNaN(value)) return null;

	const { min, max } = props;
	const tooLow = min !== undefined && value < min;
	const tooHigh = max !== undefined && value > max;
	if (!tooLow && !tooHigh) return null;

	if (min !== undefined && max !== undefined) {
		return `Ce champ doit être compris entre ${min} et ${max}.`;
	}
	return min !== undefined
		? `Ce champ doit être supérieur à ${min}.`
		: `Ce champ doit être inférieur à ${max}.`;
});

const isValid = computed(() => {
	if (props.invalid) return false;
	if (badInput.value) return false;
	if (props.required && !hasValue.value) return false;
	if (!hasValue.value) return true;

	if (props.validate) {
		// Une RegExp avec le drapeau g ou y garde sa position d'un appel à l'autre
		props.validate.lastIndex = 0;
		if (!props.validate.test(String(inputValue.value))) return false;
	}

	if (props.type === "number") {
		if (isNaN(Number(props.modelValue)) || rangeMessage.value) return false;
	}

	if (hasLimits.value && (counter.value.isShort || counter.value.isOver)) {
		return false;
	}

	return true;
});

const validateNow = () => {
	valid.value = (!hasValue.value && !badInput.value) || isValid.value;
	missing.value = props.required && !hasValue.value && !badInput.value;
};

// Une valeur changée par le parent doit mettre à jour une erreur déjà affichée
watch(
	() => props.modelValue,
	() => {
		if (!focused.value && (!valid.value || missing.value)) validateNow();
	},
	{ flush: "post" },
);

const messages = computed(() => {
	const list: string[] = [];

	if (missing.value) list.push("Ce champ est obligatoire.");
	if (!valid.value && rangeMessage.value) list.push(rangeMessage.value);

	if (!valid.value && hasLimits.value && counter.value.isShort) {
		list.push(`Minimum ${props.minLength} caractères.`);
	}

	if (rejectedFile.value) {
		list.push(`Type de fichier refusé (${describeAccept(props.accept)}).`);
	}

	return list;
});

// Le slot #error (ou le texte par défaut) n'apparaît que si rien d'autre n'explique l'erreur
const showError = computed(
	() => !valid.value && (!!slots.error || messages.value.length === 0),
);

const hasError = computed(
	() =>
		!valid.value ||
		missing.value ||
		props.invalid ||
		rejectedFile.value ||
		(hasLimits.value && counter.value.isOver),
);

/* -------------------------------------------------------------------------- */
/*  Apparence                                                                 */
/* -------------------------------------------------------------------------- */

const SIZE_CLASSES = {
	small: "px-3 pt-2 pb-3.5 text-sm rounded-lg",
	medium: "px-4 pt-2.5 pb-4 text-base rounded-xl",
	large: "px-5 pt-3 pb-5 text-lg rounded-2xl",
} as const;

const LABEL_SIZE_CLASSES_SMALL = {
	small: "text-xs",
	medium: "text-xs",
	large: "text-sm",
} as const;

const LABEL_SIZE_CLASSES = {
	small: "text-sm",
	medium: "text-base",
	large: "text-lg",
} as const;

// Barre du bas. Priorité: erreur > succès (copie) > focus > état normal
const barClass = computed(() =>
	hasError.value
		? "bg-danger"
		: success.value
			? "bg-success"
			: focused.value
				? "bg-gradient-to-r from-primary to-secondary"
				: "bg-input",
);

const boxClass = computed(() => [
	"flex w-full min-w-0 gap-2 bg-input/20 font-medium text-input-text border border-input/50 transition-colors",
	"relative",
	SIZE_CLASSES[props.size],
	"items-center",
	isTextarea.value && "min-h-24",
	props.disabled ? "cursor-not-allowed opacity-50" : "cursor-text",
	props.fieldClass,
]);

/* -------------------------------------------------------------------------- */
/*  Événements                                                                */
/* -------------------------------------------------------------------------- */

const onInput = (event: Event) => {
	const target = event.target as HTMLInputElement;

	// Ne pas émettre pendant une saisie incomplète ("-", "1e") : cela viderait le champ
	badInput.value = !!target.validity?.badInput;
	if (badInput.value) return;

	if (isNumeric.value) {
		emit(
			"update:modelValue",
			target.value === "" ? null : Number(target.value),
		);
	} else if (DATE_TYPES.has(props.type) && usesDate.value) {
		emit("update:modelValue", parseDate(target.value));
	} else {
		emit("update:modelValue", target.value);
	}
};

const onFile = (file: File | null) => {
	rejectedFile.value = false;
	emit("update:modelValue", file);
};

const onFocus = (event: FocusEvent) => {
	emit("focus", event);
	valid.value = true;
	missing.value = false;
	focused.value = true;
};

const onBlur = (event: FocusEvent) => {
	emit("blur", event);
	focused.value = false;
	validateNow();
};

const onEnter = (event: KeyboardEvent) => {
	if (!isValid.value) {
		valid.value = false;
		missing.value = props.required && !hasValue.value;
		return;
	}

	emit(
		"enter",
		(event.target as HTMLInputElement | HTMLTextAreaElement).value,
	);
	validateNow();
};

// Dans une zone de texte, Entrée fait un retour à la ligne : on valide avec Ctrl / ⌘ + Entrée
const onTextareaKeydown = (event: KeyboardEvent) => {
	if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
		event.preventDefault();
		onEnter(event);
	}
};

const toggleSwitch = () => {
	if (props.disabled || props.readonly) return;

	const next = !props.modelValue;
	valid.value = true;
	missing.value = props.required && !next;
	emit("update:modelValue", next);
	emit("enter", next.toString());
};

/* -------------------------------------------------------------------------- */
/* Copier                                                                     */
/* -------------------------------------------------------------------------- */

let copyTO: ReturnType<typeof setTimeout> | null = null;

const writeToClipboard = async (text: string) => {
	if (navigator.clipboard) {
		await navigator.clipboard.writeText(text);
		return;
	}

	// Fallback pour les contextes non sécurisés (hors HTTPS)
	const area = document.createElement("textarea");
	area.value = text;
	area.style.position = "fixed";
	area.style.opacity = "0";
	document.body.appendChild(area);
	area.select();
	const ok = document.execCommand("copy");
	area.remove();
	if (!ok) throw new Error("execCommand a échoué");
};

const copyToClipboard = async () => {
	const value = props.modelValue;
	if (value === null || value === undefined || value === "") return;

	const text = String(inputValue.value);

	try {
		await writeToClipboard(text);
		success.value = true;
		emit("copy", text);

		if (copyTO) clearTimeout(copyTO);
		copyTO = setTimeout(() => {
			success.value = false;
			copyTO = null;
		}, 2000);
	} catch (err) {
		console.error("Impossible de copier dans le presse-papiers :", err);
	}
};

onUnmounted(() => {
	if (copyTO) clearTimeout(copyTO);
});
</script>

<template>
	<!-- Interrupteur -->
	<FieldWrapper
		v-if="type === 'checkbox'"
		v-bind="rootAttrs"
		:size="size"
		flush
		:messages="messages"
		:show-error="invalid"
	>
		<div
			v-bind="controlAttrs"
			:id="fieldId"
			role="switch"
			:tabindex="disabled ? -1 : 0"
			:aria-checked="!!modelValue"
			:aria-disabled="disabled"
			:aria-readonly="readonly"
			:aria-required="required"
			:aria-invalid="hasError"
			class="group relative flex select-none items-center gap-2 pb-1 outline-none"
			:class="[
				disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
				fieldClass,
			]"
			@click="toggleSwitch"
			@keydown.space.prevent="toggleSwitch"
			@keydown.enter.prevent="toggleSwitch"
		>
			<span
				aria-hidden="true"
				class="pointer-events-none absolute inset-x-0 bottom-2 h-1 mx-2 bg-linear-to-r from-primary to-secondary opacity-0 group-focus-visible:opacity-100"
			/>
			<span class="relative h-4 w-10 shrink-0 rounded-lg bg-surface">
				<span
					class="absolute -top-1 left-0 h-6 w-6 rounded-full bg-primary transition-transform duration-200"
					:class="modelValue ? 'translate-x-4' : 'translate-x-0'"
				/>
			</span>
			<span
				v-if="label"
				class="font-semibold text-muted"
				:class="[LABEL_SIZE_CLASSES[size], labelClass]"
			>
				{{ label }}
				<span v-if="required" class="text-danger">*</span>
			</span>
		</div>

		<template v-if="slots.error" #error>
			<slot name="error" />
		</template>
		<template v-if="slots.indications" #indications>
			<slot name="indications" />
		</template>
	</FieldWrapper>

	<!-- Zone de texte enrichie -->
	<RichTextarea
		v-else-if="isTextarea && rich"
		v-bind="attrs"
		:size="size"
		:model-value="textValue"
		:value="textValue"
		:label="label"
		:placeholder="placeholder"
		:disabled="disabled"
		:invalid="invalid || !valid"
		:required="required"
		:min-length="minLength"
		:max-length="maxLength"
		:actions="actions"
		:tools="tools"
		@update:model-value="emit('update:modelValue', $event)"
		@focus="emit('focus', $event)"
		@blur="emit('blur', $event)"
		@enter="emit('enter', $event)"
	/>

	<!-- Champs standards : texte, zone de texte simple, fichier -->
	<FieldWrapper
		v-else
		v-bind="rootAttrs"
		:size="size"
		:messages="messages"
		:show-error="showError"
	>
		<div :class="boxClass" class="h-full">
			<span
				aria-hidden="true"
				class="pointer-events-none absolute inset-x-0 bottom-2 h-1 mx-2 rounded-full transition-colors duration-200"
				:class="barClass"
			/>
			<component
				:is="icon"
				v-if="icon"
				class="h-6 w-6 shrink-0 text-muted"
			/>
			<div
				class="flex min-w-0 flex-1 flex-col"
				:class="{ 'self-stretch': isTextarea }"
			>
				<label
					v-if="label"
					:for="fieldId"
					class="text-muted"
					:class="[LABEL_SIZE_CLASSES_SMALL[size], labelClass]"
				>
					{{ label }}
					<span v-if="required" class="text-danger">*</span>
				</label>

				<InputFile
					v-bind="controlAttrs"
					v-if="type === 'file'"
					:class="inputClass"
					:model-value="modelValue as File | null"
					:input-id="fieldId"
					:accept="accept"
					:disabled="disabled"
					:invalid="hasError"
					:placeholder="placeholder || undefined"
					@update:model-value="onFile"
					@reject="rejectedFile = true"
				/>
				<textarea
					v-else-if="isTextarea"
					v-bind="controlAttrs"
					:id="fieldId"
					class="min-w-0 w-full h-full grow resize-none bg-transparent outline-none"
					:class="inputClass"
					:aria-invalid="hasError"
					:required="required"
					:readonly="readonly"
					:value="textValue"
					:placeholder="placeholder"
					:disabled="disabled"
					@input="onInput"
					@focus="onFocus"
					@blur="onBlur"
					@keydown="onTextareaKeydown"
				/>

				<template v-else>
					<input
						v-bind="controlAttrs"
						:id="fieldId"
						:type="
							type === 'password'
								? isPwdVisible
									? 'text'
									: 'password'
								: type
						"
						class="w-full min-w-0 grow bg-transparent outline-none"
						:class="[
							{
								'h-6 cursor-pointer':
									type === 'color' || type === 'range',
							},
							inputClass,
						]"
						:aria-invalid="hasError"
						:required="required"
						:value="inputValue"
						:placeholder="placeholder"
						:disabled="disabled"
						:readonly="readonly"
						:min="min"
						:max="max"
						@input="onInput"
						@focus="onFocus"
						@blur="onBlur"
						@keydown.enter="onEnter"
					/>
				</template>
			</div>
			<template v-if="type !== 'file' && !isTextarea">
				<button
					v-if="copy && type !== 'password'"
					type="button"
					class="shrink-0 transition-colors cursor-pointer"
					:class="success ? 'text-success' : 'text-muted'"
					:aria-label="
						success
							? 'Copié !'
							: 'Copier le texte dans le presse-papiers'
					"
					:disabled="disabled || !hasValue"
					@click="copyToClipboard"
				>
					<ClipboardDocumentCheckIcon
						v-if="success"
						class="h-5 w-5"
					/>
					<ClipboardDocumentIcon v-else class="h-5 w-5" />
				</button>
				<!-- Annonce la copie aux lecteurs d'écran -->
				<span
					v-if="copy && type !== 'password'"
					class="sr-only"
					role="status"
					aria-live="polite"
				>
					{{ success ? "Copié dans le presse-papiers" : "" }}
				</span>
				<button
					v-if="type === 'password'"
					type="button"
					class="shrink-0 text-muted cursor-pointer"
					:aria-label="
						isPwdVisible
							? 'Masquer le mot de passe'
							: 'Afficher le mot de passe'
					"
					@click="isPwdVisible = !isPwdVisible"
				>
					<EyeIcon v-if="isPwdVisible" class="h-5 w-5" />
					<EyeSlashIcon v-else class="h-5 w-5" />
				</button>
			</template>
		</div>

		<template v-if="slots.error" #error>
			<slot name="error" />
		</template>
		<template v-if="slots.indications" #indications>
			<slot name="indications" />
		</template>
		<template v-if="hasLimits" #counter>
			<CharCounter
				:length="textValue.length"
				:min="minLength"
				:max="maxLength"
				:format="isTextarea ? 'ratio' : 'remaining'"
			/>
		</template>
	</FieldWrapper>
</template>
