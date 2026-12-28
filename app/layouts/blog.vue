<!--
	Default layout with asides
-->
<script setup lang="ts">
import Navbar from "~/components/page/Navbar.vue";
import Toolbar from "~/components/page/Toolbar.vue";
import Sidebar from "~/components/page/Sidebar.vue";
import Breadcrumb from "~/components/page/Breadcrumb.vue";

const page = usePage();
</script>
<template>
	<div class="layout-grid grid grid-cols-12">
		<aside
			id="side-left"
			class="left-sidebar flex flex-col items-start gap-4 bg-surface text-surface-text border-r border-surface-border p-6 overflow-y-auto"
		>
			<Sidebar />
		</aside>

		<div
			id="toolbar"
			class="toolbar-wrapper flex items-center bg-ghost border-b border-ghost-border p-4 sm:px-8"
		>
			<Toolbar
				:title="page.title"
				:main="page.main"
				:actions="page.actions"
				:back="page.back"
				:canGoBack="page.canGoBack"
				:tabs="page.tabbar?.tabs"
			/>
		</div>

		<div
			id="breadcrumb"
			class="breadcrumb-wrapper flex items-center bg-ghost border-b border-ghost-border overflow-x-auto overflow-y-hidden whitespace-nowrap"
		>
			<div class="flex items-center gap-2 p-4 sm:px-8">
				<Breadcrumb
					:section="page.section || 'blog'"
					:path="page.breadcrumb || []"
				/>
			</div>
		</div>

		<main class="main-content flex flex-col gap-4 min-w-0 max-w-full py-6">
			<slot />

			<footer
				id="footer"
				class="footer flex flex-col gap-2 max-w-full h-fit"
			>
				<ul
					class="flex flex-wrap justify-center gap-4 text-sm text-surface-text-muted text-center"
				>
					<li>
						<RouterLink
							to="/legal/terms"
							class="styled-link"
						>
							CGU
						</RouterLink>
					</li>
					<li>
						<RouterLink
							to="/press"
							class="styled-link"
						>
							Presse
						</RouterLink>
					</li>
					<li>
						<RouterLink
							to="/help"
							class="styled-link"
						>
							Aide
						</RouterLink>
					</li>
					<li>
						<RouterLink
							to="/settings/appearance"
							class="styled-link"
						>
							Accessibilité
						</RouterLink>
					</li>
					<li>
						<RouterLink
							to="/legal/privacy"
							class="styled-link"
						>
							Confidentialité
						</RouterLink>
					</li>
				</ul>
				<p class="text-sm text-surface-text-muted text-center">
					&copy; 2026 Ademyst. Tous droits réservés.
				</p>
			</footer>
		</main>

		<nav id="navigation" class="navigation-wrapper flex items-center justify-between bg-surface text-surface-text border-t border-surface-border px-4">
			<Navbar />
		</nav>

		<aside
			id="side-right"
			class="right-sidebar text-surface-text border-l border-surface-border p-6 overflow-y-auto"
		/>
	</div>
</template>
<style scoped>
.layout-grid {
	height: 100dvh;
	min-height: 100dvh;
	max-height: 100dvh;
	overflow: hidden;
	grid-template-rows: 80px 64px minmax(0, 1fr);
	grid-template-areas:
		"left left left header header header header header header right right right"
		"left left left breadcrumb breadcrumb breadcrumb breadcrumb breadcrumb breadcrumb right right right"
		"left left left main main main main main main right right right";
}

.toolbar-wrapper {
	grid-area: header;
}

.breadcrumb-wrapper {
	grid-area: breadcrumb;
}

.left-sidebar {
	grid-area: left;
}

.main-content {
	grid-area: main;
	min-height: 0;
	overflow-y: auto;
}

.right-sidebar {
	grid-area: right;
}

.breadcrumb-wrapper {
	grid-area: breadcrumb;
}

@media (max-width: 1024px) {
	.layout-grid {
		grid-template-columns: repeat(9, minmax(0, 1fr));
		grid-template-rows: 80px 64px minmax(0, 1fr);
		grid-template-areas:
			"left left left header header header header header header"
			"left left left breadcrumb breadcrumb breadcrumb breadcrumb breadcrumb breadcrumb"
			"left left left main main main main main main";
	}

	.right-sidebar {
		display: none;
	}
}

.navigation-wrapper {
	display: none;
}

@media (max-width: 640px) {
	.layout-grid {
		grid-template-columns: 1fr;
		grid-template-rows: 80px 64px minmax(0, 1fr) 72px;
		grid-template-areas:
			"header"
			"breadcrumb"
			"main"
			"navigation";
	}

	.left-sidebar {
		display: none;
	}

	.navigation-wrapper {
		display: block;
		grid-area: navigation;
	}
}
</style>
