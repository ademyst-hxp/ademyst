<script setup lang="ts">
import type { Post } from "~~/shared/models/interactions";
import PostBox from "./Post.vue";

const props = withDefaults(
	defineProps<{
		posts: Post[];
		triggerPostVisit?: boolean;
		answersPreview?: {
			channel?: "all" | "following" | null;
			max?: number;
			showSeeMore?: boolean;
		};
	}>(),
	{
		answersPreview: () => ({
			channel: null,
			max: 3,
			showSeeMore: true,
		}),
	},
);

const emit = defineEmits<{
	(event: "post-click", post: Post): void;
}>();

const handlePostClick = (post: Post) => {
	emit("post-click", post);
};
</script>
<template>
	<div class="flex flex-col">
		<template v-for="(post, index) in posts" :key="post.id">
			<PostBox
				:id="'in-list-' + post.id"
				:data="post"
				class="p-4 duration-150 hover:bg-ghost sm:px-8 sm:py-6"
				:triggerPostVisit="triggerPostVisit"
				:answers-preview="answersPreview"
				@post-click="handlePostClick(post)"
			/>
			<hr
				v-if="index < posts.length - 1"
				class="bg-surface-border border-0 rounded-full h-px"
			/>
		</template>
	</div>
</template>
