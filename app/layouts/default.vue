<!--
	Default layout with asides
-->
<script setup lang="ts">
import Navbar from "~/components/page/Navbar.vue";
import Toolbar from "~/components/page/Toolbar.vue";
import Sidebar from "~/components/page/Sidebar.vue";
import TabBar from "~/components/TabBar.vue";

const page = usePage();

// modelValue/tabs peuvent être des refs ou des getters : on les résout ici
// pour que la barre se mette à jour quand ils changent.
const tabbarTabs = computed(() => toValue(page.value.tabbar?.tabs) ?? []);
const tabbarValue = computed(() => toValue(page.value.tabbar?.modelValue) ?? "");
</script>
<template>
	<div
		class="layout-grid grid grid-cols-12"
		:class="{ 'has-tabbar': page.tabbar }"
	>
		<aside
			id="side-left"
			class="left-sidebar flex flex-col items-start gap-4 bg-surface text-surface-text border-r border-surface-border p-6 overflow-y-auto"
		>
			<Sidebar />
		</aside>

		<div id="toolbar" class="toolbar-wrapper flex items-center p-4 sm:px-8">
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
			v-if="page.tabbar"
			id="tabbar"
			class="tabbar-wrapper flex items-center px-4 sm:px-8"
		>
			<TabBar
				:model-value="tabbarValue"
				:tabs="tabbarTabs"
				@update:model-value="page.tabbar.onUpdate"
				removePadding
			/>
		</div>

		<main class="main-content flex flex-col gap-4 min-w-0 max-w-full py-6">
			<slot />

			<footer
				id="footer"
				class="footer flex flex-col gap-2 max-w-full h-fit"
			>
				<ul
					class="flex flex-wrap justify-center gap-4 text-sm text-center"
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
	--tabbar-height: 0px;
	height: 100dvh;
	min-height: 100dvh;
	max-height: 100dvh;
	overflow: hidden;
	grid-template-rows: 80px var(--tabbar-height) minmax(0, 1fr);
	grid-template-areas:
		"left left left header header header header header header right right right"
		"left left left tabbar tabbar tabbar tabbar tabbar tabbar right right right"
		"left left left main main main main main main right right right";
}

/* Sans barre d'onglets, la rangée est à 0px et main occupe tout l'espace */
.layout-grid.has-tabbar {
	--tabbar-height: 48px;
}

.toolbar-wrapper {
	grid-area: header;
}

.tabbar-wrapper {
	grid-area: tabbar;
	min-width: 0;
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

@media (max-width: 1024px) {
	.layout-grid {
		grid-template-columns: repeat(9, minmax(0, 1fr));
		grid-template-rows: 80px var(--tabbar-height) minmax(0, 1fr);
		grid-template-areas:
			"left left left header header header header header header"
			"left left left tabbar tabbar tabbar tabbar tabbar tabbar"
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
		grid-template-rows: 80px var(--tabbar-height) minmax(0, 1fr) 72px;
		grid-template-areas:
			"header"
			"tabbar"
			"main"
			"navigation";
	}

	.left-sidebar {
		display: none;
	}

	.navigation-wrapper {
		display: flex;
		grid-area: navigation;
	}
}
</style>
