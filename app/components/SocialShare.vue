<script lang="ts">
export type ShareChannels = {
	instagram: "dm" | "story";
	tiktok: "dm" | "story";
	whatsapp: "dm" | "story";
	snapchat: "dm" | "story";
	x: "post" | "dm";
	bluesky: "post" | "dm";
	discord: "dm";
};

export type Network = keyof ShareChannels;

export interface ShareResult {
	/** intent : lien prérempli ; native : feuille de partage ; clipboard : à coller à la main */
	method: "intent" | "native" | "clipboard" | "cancelled" | "failed";
	message?: string;
}

const enc = encodeURIComponent;

function openTab(url: string): boolean {
	const tab = window.open(url, "_blank");
	if (tab) tab.opener = null;
	return tab !== null;
}

function openIntent(url: string, message?: string): ShareResult {
	return openTab(url)
		? { method: "intent", message }
		: { method: "failed", message: "Fenêtre bloquée par le navigateur." };
}

/**
 * Pour les réseaux sans intent : copie le lien puis ouvre l'application.
 * La copie et l'ouverture sont lancées sans attente entre les deux,
 * sinon le navigateur bloque la nouvelle fenêtre (Safari surtout).
 */
async function copyAndOpen(
	link: string,
	url: string,
	hint: string,
): Promise<ShareResult> {
	const copy: Promise<boolean> = navigator.clipboard
		? navigator.clipboard.writeText(link).then(
				() => true,
				() => false,
			)
		: Promise.resolve(false);
	const opened = openTab(url);

	if (!(await copy))
		return {
			method: "failed",
			message: `Copie impossible. Lien : ${link}`,
		};
	return {
		method: "clipboard",
		message: opened
			? `Lien copié. ${hint}`
			: `Lien copié. Ouvrez l'application. ${hint}`,
	};
}

/** Feuille de partage du système. Renvoie null si elle n'est pas disponible. */
async function nativeShare(link: string): Promise<ShareResult | null> {
	if (!navigator.share) return null;
	try {
		await navigator.share({ url: link });
		return { method: "native" };
	} catch (error) {
		return (error as Error).name === "AbortError"
			? { method: "cancelled" }
			: null;
	}
}

export async function shareToInstagram(
	link: string,
	channel: ShareChannels["instagram"] = "dm",
): Promise<ShareResult> {
	if (channel === "story") {
		return copyAndOpen(
			link,
			"https://www.instagram.com/",
			"Créez une story et ajoutez le sticker « Lien ».",
		);
	}
	return (
		(await nativeShare(link)) ??
		copyAndOpen(
			link,
			"https://www.instagram.com/direct/inbox/",
			"Collez-le dans une conversation.",
		)
	);
}

export async function shareToTikTok(
	link: string,
	channel: ShareChannels["tiktok"] = "dm",
): Promise<ShareResult> {
	return channel === "dm"
		? copyAndOpen(
				link,
				"https://www.tiktok.com/messages",
				"Collez-le dans une conversation.",
			)
		: copyAndOpen(
				link,
				"https://www.tiktok.com/",
				"Créez une story et collez le lien en texte.",
			);
}

export async function shareToWhatsApp(
	link: string,
	channel: ShareChannels["whatsapp"] = "dm",
): Promise<ShareResult> {
	// Aucun paramètre ne cible le statut : l'utilisateur le choisit dans WhatsApp.
	return openIntent(
		`https://wa.me/?text=${enc(link)}`,
		channel === "story"
			? "Choisissez « Mon statut » dans la liste."
			: undefined,
	);
}

export async function shareToSnapchat(
	link: string,
	channel: ShareChannels["snapchat"] = "dm",
): Promise<ShareResult> {
	return openIntent(
		`https://www.snapchat.com/share?link=${enc(link)}`,
		channel === "story" ? "Choisissez « Ma story » à l’envoi." : undefined,
	);
}

export async function shareToX(
	link: string,
	channel: ShareChannels["x"] = "post",
): Promise<ShareResult> {
	return channel === "post"
		? openIntent(`https://x.com/intent/post?url=${enc(link)}`)
		: // Intent historique des DM : à tester, X est en train de migrer vers X Chat.
			openIntent(`https://x.com/messages/compose?text=${enc(link)}`);
}

export async function shareToBluesky(
	link: string,
	channel: ShareChannels["bluesky"] = "post",
): Promise<ShareResult> {
	return channel === "post"
		? openIntent(`https://bsky.app/intent/compose?text=${enc(link)}`)
		: copyAndOpen(
				link,
				"https://bsky.app/messages",
				"Collez-le dans une conversation.",
			);
}

export async function shareToDiscord(
	link: string,
	_channel: ShareChannels["discord"] = "dm",
): Promise<ShareResult> {
	return copyAndOpen(
		link,
		"https://discord.com/channels/@me",
		"Collez-le dans un salon ou un message privé.",
	);
}

const sharers: {
	[N in Network]: (
		link: string,
		channel?: ShareChannels[N],
	) => Promise<ShareResult>;
} = {
	instagram: shareToInstagram,
	tiktok: shareToTikTok,
	whatsapp: shareToWhatsApp,
	snapchat: shareToSnapchat,
	x: shareToX,
	bluesky: shareToBluesky,
	discord: shareToDiscord,
};

/** Point d'entrée unique. Le canal est vérifié selon le réseau. */
export function share<N extends Network>(
	network: N,
	link: string,
	channel?: ShareChannels[N],
): Promise<ShareResult> {
	return sharers[network](link, channel);
}
</script>

<script setup lang="ts">
import { computed, h, onBeforeUnmount, onMounted, ref, type Component } from "vue";
import {
	ArrowPathRoundedSquareIcon,
	ChatBubbleOvalLeftIcon,
	CheckIcon,
	ChevronLeftIcon,
	ChevronRightIcon,
	LinkIcon,
	PencilSquareIcon,
	PlusCircleIcon,
	ShareIcon,
} from "@heroicons/vue/24/outline";

import Box from "./base/Box.vue";
import Popup from "./base/Popup.vue";
import Button from "./Button.vue";
import Input from "./Input.vue";

const props = defineProps<{
	link: string;
	title?: string;
	/** Identifiant de la publication à citer (absent pour un profil) */
	quoteId?: string;
}>();
const emit = defineEmits<{
	close: [];
	shared: [network: Network, result: ShareResult];
}>();

const feedback = ref("");
const copied = ref(false);
const canShareNatively = ref(false);

/* -------------------------------------------------------------------------- */
/*  Canaux                                                                    */
/* -------------------------------------------------------------------------- */

interface Channel {
	key: string;
	name: string;
	detail?: string;
	icon: Component;
	variant: "primary" | "secondary";
	handler: () => void | Promise<void>;
}

/**
 * Logo du réseau (masque CSS : il prend la couleur du texte), avec une
 * pastille qui distingue les canaux d'un même réseau.
 */
const networkIcon = (network: Network, badge: Component): Component => {
	const mask = `url(https://cdn.simpleicons.org/${network}) center / contain no-repeat`;

	return () =>
		h("span", { class: "relative block", "aria-hidden": "true" }, [
			h("span", {
				class: "block h-full w-full bg-current",
				style: { mask },
			}),
			h(
				"span",
				{
					class: "absolute -right-2.5 -bottom-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-page text-text",
				},
				[h(badge, { class: "h-3.5 w-3.5" })],
			),
		]);
};

const dm = { id: "dm", label: "Message", badge: ChatBubbleOvalLeftIcon } as const;
const story = { id: "story", label: "Story", badge: PlusCircleIcon } as const;
const post = { id: "post", label: "Publier", badge: PencilSquareIcon } as const;

function networkChannels<N extends Network>(
	network: N,
	name: string,
	list: { id: ShareChannels[N]; label: string; badge: Component }[],
): Channel[] {
	return list.map(({ id, label, badge }) => ({
		key: `${network}-${id}`,
		name,
		detail: label,
		icon: networkIcon(network, badge),
		variant: "secondary",
		handler: () => onShare(network, id),
	}));
}

const socialChannels: Channel[] = [
	...networkChannels("instagram", "Instagram", [dm, story]),
	...networkChannels("tiktok", "TikTok", [dm, story]),
	...networkChannels("whatsapp", "WhatsApp", [
		dm,
		{ ...story, label: "Statut" },
	]),
	...networkChannels("snapchat", "Snapchat", [dm, story]),
	...networkChannels("x", "X", [post, dm]),
	...networkChannels("bluesky", "Bluesky", [post, dm]),
	...networkChannels("discord", "Discord", [dm]),
];

const channels = computed<Channel[]>(() => {
	const list: Channel[] = [];

	if (props.quoteId) {
		list.push({
			key: "quote",
			name: "Citer",
			icon: ArrowPathRoundedSquareIcon,
			variant: "primary",
			handler: quote,
		});
	}

	list.push({
		key: "copy",
		name: "Copier le lien",
		icon: copied.value ? CheckIcon : LinkIcon,
		variant: "primary",
		handler: copyLink,
	});

	if (canShareNatively.value) {
		list.push({
			key: "native",
			name: "Partager via…",
			icon: ShareIcon,
			variant: "primary",
			handler: async () => {
				const result = await nativeShare(props.link);
				if (!result) feedback.value = "Partage indisponible.";
			},
		});
	}

	return [...list, ...socialChannels];
});

async function onShare<N extends Network>(
	network: N,
	channel: ShareChannels[N],
) {
	const result = await share(network, props.link, channel);
	feedback.value = result.message ?? "";
	emit("shared", network, result);
}

async function quote() {
	emit("close");
	await navigateTo(`/write?quote=${props.quoteId}`);
}

async function copyLink() {
	try {
		await navigator.clipboard.writeText(props.link);
		copied.value = true;
		feedback.value = "Lien copié.";
	} catch {
		feedback.value = `Copie impossible. Lien : ${props.link}`;
	}
}

/* -------------------------------------------------------------------------- */
/*  Carrousel                                                                 */
/* -------------------------------------------------------------------------- */

const track = ref<HTMLUListElement | null>(null);
const atStart = ref(true);
const atEnd = ref(false);

const updateEdges = () => {
	const el = track.value;
	if (!el) return;

	atStart.value = el.scrollLeft <= 1;
	atEnd.value = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;
};

const scrollTrack = (direction: 1 | -1) => {
	const el = track.value;
	el?.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: "smooth" });
};

let observer: ResizeObserver | null = null;

onMounted(() => {
	canShareNatively.value = !!navigator.share;

	// La fenêtre est téléportée : la piste est mesurée dès qu'elle a une taille
	observer = new ResizeObserver(updateEdges);
	if (track.value) observer.observe(track.value);
});

onBeforeUnmount(() => observer?.disconnect());
</script>
<template>
	<Popup @close="emit('close')">
		<Box class="w-full max-h-full sm:w-lg" role="dialog" aria-modal="true">
			<h2
				class="text-xl font-semibold text-surface-text text-center font-title sm:text-3xl"
			>
				{{ title || "Partager" }}
			</h2>

			<Input :model-value="link" label="Lien" copy readonly />

			<div class="flex min-w-0 flex-col gap-2">
				<ul
					ref="track"
					class="flex min-w-0 snap-x snap-mandatory gap-2 overflow-x-auto py-1 scrollbar-none [&::-webkit-scrollbar]:hidden"
					@scroll.passive="updateEdges"
				>
					<li
						v-for="channel in channels"
						:key="channel.key"
						class="flex w-20 shrink-0 snap-start flex-col items-center gap-2"
					>
						<Button
							round
							:icon="channel.icon"
							:variant="channel.variant"
							:handler="channel.handler"
							:title="
								channel.detail
									? `${channel.name} : ${channel.detail}`
									: channel.name
							"
							:aria-label="
								channel.detail
									? `${channel.name} : ${channel.detail}`
									: channel.name
							"
						/>
						<span
							class="flex flex-col text-center text-xs leading-tight"
							aria-hidden="true"
						>
							<span class="font-medium">{{ channel.name }}</span>
							<span
								v-if="channel.detail"
								class="text-surface-text-muted"
							>
								{{ channel.detail }}
							</span>
						</span>
					</li>
				</ul>

				<div class="flex justify-center gap-2 max-sm:hidden">
					<Button
						:icon="ChevronLeftIcon"
						variant="secondary"
						size="small"
						aria-label="Canaux précédents"
						:disabled="atStart"
						:handler="() => scrollTrack(-1)"
					/>
					<Button
						:icon="ChevronRightIcon"
						variant="secondary"
						size="small"
						aria-label="Canaux suivants"
						:disabled="atEnd"
						:handler="() => scrollTrack(1)"
					/>
				</div>
			</div>

			<p role="status" class="text-sm text-surface-text-muted text-center">
				{{ feedback }}
			</p>

			<Button
				label="Fermer"
				variant="link"
				class="self-center"
				:handler="() => emit('close')"
			/>
		</Box>
	</Popup>
</template>
