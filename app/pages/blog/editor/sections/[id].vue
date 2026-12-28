<script setup lang="ts">
import SectionForm from "~/components/elements/blog/SectionForm.vue";

definePageMeta({
	title: "Modifier la section | Ademyst",
	layout: "blog",
	middleware: ["blog-editor"],
});

useHead({
	title: "Modifier la section | Ademyst",
	meta: [{ name: "robots", content: "noindex, nofollow" }],
});

const route = useRoute();

const sectionId = computed(() => String(route.params.id));
</script>

<template>
	<!-- La clé recrée le formulaire quand on passe d'une section à une autre. -->
	<SectionForm :key="sectionId" :section-id="sectionId" />
</template>
