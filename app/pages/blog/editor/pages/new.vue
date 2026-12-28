<script setup lang="ts">
import PageForm from "~/components/elements/blog/PageForm.vue";

definePageMeta({
	title: "Nouvelle page | Ademyst",
	layout: "blog",
	middleware: ["blog-editor"],
});

useHead({
	title: "Nouvelle page | Ademyst",
	meta: [{ name: "robots", content: "noindex, nofollow" }],
});

const route = useRoute();

const sectionId = computed(() =>
	typeof route.query.section === "string" ? route.query.section : undefined,
);

const isIndex = computed(() => route.query.index === "true");
</script>

<template>
	<PageForm :initial-section-id="sectionId" :initial-is-index="isIndex" />
</template>
