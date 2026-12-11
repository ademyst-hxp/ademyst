<script setup lang="ts">
import PageForm from "~/components/elements/blog/PageForm.vue";

definePageMeta({
	title: "Modifier la page | Ademyst",
	layout: "blog",
	middleware: ["blog-editor"],
});

useHead({
	title: "Modifier la page | Ademyst",
	meta: [{ name: "robots", content: "noindex, nofollow" }],
});

const route = useRoute();

const pageId = computed(() => String(route.params.id));
</script>

<template>
	<!-- La clé recrée le formulaire quand on passe d'une page à une autre. -->
	<PageForm :key="pageId" :page-id="pageId" />
</template>
