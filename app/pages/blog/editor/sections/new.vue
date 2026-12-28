<script setup lang="ts">
import SectionForm from "~/components/elements/blog/SectionForm.vue";

definePageMeta({
	title: "Nouvelle section | Ademyst",
	layout: "blog",
	middleware: ["blog-editor"],
});

useHead({
	title: "Nouvelle section | Ademyst",
	meta: [{ name: "robots", content: "noindex, nofollow" }],
});

const route = useRoute();

const parentId = computed(() =>
	typeof route.query.parent === "string" ? route.query.parent : undefined,
);
</script>

<template>
	<SectionForm :initial-parent-id="parentId" />
</template>
