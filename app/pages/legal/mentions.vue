<script setup lang="ts">
import { BuildingOffice2Icon, EnvelopeIcon } from "@heroicons/vue/24/outline";

import Header from "~/components/page/Header.vue";
import Section from "~/components/page/Section.vue";

definePageMeta({
	title: "Ademyst: Mentions légales",
	description: "Mentions légales de la plateforme Ademyst.",
	layout: "blog",
});

useHead({
	title: "Ademyst: Mentions légales",
	meta: [
		{
			name: "description",
			content: "Mentions légales de la plateforme Ademyst.",
		},
		{
			name: "keywords",
			content: "Ademyst, mentions légales, éditeur, hébergement",
		},
		{
			name: "author",
			content: "Ejnalo",
		},
		{
			name: "viewport",
			content: "width=device-width, initial-scale=1.0",
		},
	],
});

usePage({
	title: "Mentions légales",
	section: "legal",
	breadcrumb: [
		{
			label: "Accueil",
			href: "/",
		},
		{
			label: "Mentions légales",
			href: "/legal/mentions",
		},
	],
});
</script>
<template>
	<Header>
		<h2 class="text-3xl font-bold font-title">Mentions légales</h2>

		<div class="flex flex-col gap-1">
			<p class="text-surface-text-muted">
				Dernière mise à jour: 23 octobre 2026
			</p>
			<p class="text-surface-text-muted">
				Entrée en vigueur: 23 octobre 2026
			</p>
		</div>
	</Header>

	<article class="prose prose-surface max-w-none post-content">
		<Section>
			<h2 class="font-title">1. Éditeur</h2>

			<p>Le site et la plateforme Ademyst sont édités par :</p>

			<div
				class="not-prose rounded-2xl bg-surface border border-surface-border px-6 py-4"
			>
				<p class="font-bold text-lg">Loan JEAN</p>
				<div>
					<p class="text-surface-text-muted">
						Éditeur personne physique
					</p>
					<p class="text-surface-text-muted">
						E-mail: contact@ejnalo.com
					</p>
				</div>
			</div>
		</Section>

		<Section>
			<h2 class="font-title">2. Directeur de la publication</h2>

			<p>
				<strong>Loan JEAN</strong>
			</p>
		</Section>

		<Section>
			<h2 class="font-title">3. Hébergement et infrastructure</h2>

			<h3 class="font-title">Cloudflare</h3>

			<p>
				Ademyst utilise Cloudflare Workers pour l'hébergement et la
				distribution de son interface web.
			</p>

			<p>
				<strong>Cloudflare, Inc.</strong><br />
				101 Townsend Street<br />
				San Francisco, CA 94107<br />
				États-Unis
			</p>

			<h3 class="font-title">Supabase</h3>

			<p>
				Ademyst utilise Supabase pour sa base de données PostgreSQL et
				son stockage de fichiers via Supabase Storage.
			</p>

			<p>
				<strong>Supabase, Inc.</strong>
			</p>
		</Section>
		<Section>
			<h2 class="font-title">4. Propriété intellectuelle</h2>

			<p>
				Le nom « Ademyst », son identité visuelle, son logo, ses
				interfaces, son code, ses textes et les éléments graphiques
				propres à la plateforme sont protégés par les dispositions
				applicables en matière de propriété intellectuelle.
			</p>

			<p>
				Les contenus publiés par les utilisateurs restent la propriété
				de leurs auteurs ou de leurs titulaires de droits, sous réserve
				des droits accordés à Ademyst dans les Conditions Générales
				d'Utilisation.
			</p>
		</Section>

		<Section>
			<h2 class="font-title">5. Contenus publiés par les utilisateurs</h2>

			<p>Ademyst permet à ses utilisateurs de publier des contenus.</p>

			<p>
				Chaque utilisateur demeure responsable des contenus qu'il
				publie.
			</p>
		</Section>
		<Section>
			<h2 class="font-title">6. Données personnelles</h2>

			<p>
				Les traitements de données personnelles effectués dans le cadre
				d'Ademyst sont décrits dans la
				<a href="/legal/privacy" class="styled-link">
					Politique de confidentialité </a
				>.
			</p>
		</Section>
		<Section>
			<h2 class="font-title">7. Conditions d'utilisation</h2>

			<p>
				Les règles applicables à l'utilisation de la plateforme sont
				disponibles dans les
				<a href="/legal/terms" class="styled-link">
					Conditions Générales d'Utilisation </a
				>.
			</p>
		</Section>
		<Section>
			<h2 class="font-title">8. Cookies et traceurs</h2>

			<p>
				Ademyst peut utiliser des cookies et autres traceurs nécessaires
				au fonctionnement du service.
			</p>

			<p>
				Les informations relatives à ces technologies sont détaillées
				dans la Politique de confidentialité.
			</p>
		</Section>
		<Section>
			<h2 class="font-title">9. Responsabilité</h2>

			<p>
				Ademyst met en œuvre des moyens raisonnables afin de maintenir
				un service fiable et sécurisé.
			</p>

			<p>
				Ademyst ne saurait toutefois garantir l'exactitude ou
				l'exhaustivité de l'ensemble des contenus publiés par les
				utilisateurs.
			</p>

			<p>
				Les contenus publiés par les utilisateurs n'engagent pas
				nécessairement Ademyst.
			</p>
		</Section>
		<Section>
			<h2 class="font-title">10. Droit applicable</h2>

			<p>
				Les présentes mentions légales sont soumises au droit français,
				sous réserve des dispositions impératives applicables.
			</p>

			<h2 class="font-title">11. Contact</h2>

			<div
				class="not-prose flex items-center gap-3 rounded-2xl bg-surface border border-surface-border px-6 py-4"
			>
				<EnvelopeIcon class="w-6 h-6 text-primary" />

				<div class="-space-y-1 m-0!">
					<span class="block font-semibold">Ademyst</span>
					<span class="block text-surface-text-muted"
						>ademyst@proton.me</span
					>
				</div>
			</div>
		</Section>
	</article>
</template>
