import { computed, shallowRef, toValue, watchEffect } from "vue";
import type { Component, MaybeRefOrGetter, ShallowRef } from "vue";

export interface PageAction {
	icon: Component;
	label?: string;
	onClick: () => void;
}

export interface PageTabBarItem {
	label: string;
	value: string;
	icon?: Component;
}

export interface PageTabBar {
	tabs: MaybeRefOrGetter<PageTabBarItem[]>;
	modelValue: MaybeRefOrGetter<string>;
	onUpdate: (value: string) => void;
}

export interface PageProperties {
	title?: string;
	section?: string;
	breadcrumb?: {
		label: string;
		href?: string;
	}[];
	main?: "session" | null;
	actions?: PageAction[];
	back?: PageAction;
	canGoBack?: boolean;
	tabbar?: PageTabBar;
}

interface StoredPageProperties {
	path: string;
	properties: PageProperties;
}

const pagePropertiesByApp = new WeakMap<
	object,
	ShallowRef<StoredPageProperties | null>
>();

const getPageProperties = (app: object) => {
	let properties = pagePropertiesByApp.get(app);

	if (!properties) {
		properties = shallowRef<StoredPageProperties | null>(null);
		pagePropertiesByApp.set(app, properties);
	}

	return properties;
};

export function usePage(properties?: MaybeRefOrGetter<PageProperties>) {
	const route = useRoute();
	const stored = getPageProperties(useNuxtApp());

	if (properties !== undefined) {
		watchEffect(() => {
			stored.value = {
				path: route.path,
				properties: toValue(properties),
			};
		});
	}

	return computed(() =>
		stored.value?.path === route.path ? stored.value.properties : {},
	);
}
