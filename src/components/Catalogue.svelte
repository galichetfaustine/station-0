<script lang="ts">
// Îlot du catalogue (US1.1, US1.4) : la liste est rendue au build, les filtres s'activent avec JavaScript.
// Au chargement, la date du jour remplace celle du build : une date passée depuis n'est jamais affichée.
import { onMount } from "svelte";
import { formatNote } from "../lib/bareme";
import {
	applyFilters,
	type CatalogueFilters,
	type CatalogueRace,
	COUNTRY_VALUES,
	DEFAULT_FILTERS,
	nextEvent,
	parseFilters,
	serializeFilters,
} from "../lib/catalogue";
import { COUNTRY_LABELS, formatEventDates, todayInParis } from "../lib/dates";
import { withBase } from "../lib/paths";
import RacePhoto from "./RacePhoto.svelte";

interface Props {
	races: CatalogueRace[];
	/** Sous-dossier du site, pour les liens vers les fiches. */
	base: string;
	/** Date du build (AAAA-MM-JJ), remplacée par la date du jour dans le navigateur. */
	buildDate: string;
}
const { races, base, buildDate }: Props = $props();

let filters = $state<CatalogueFilters>({ ...DEFAULT_FILTERS });
let ready = $state(false);
let moreOpen = $state(false);
let today = $state(buildDate);
const visible = $derived(applyFilters(races, filters, today));

const FORMAT_LABELS = {
	solo: "Solo",
	duo: "Duo",
	relais: "Relais",
	equipe: "Équipe",
} as const;

/** Réglages repliés qui filtrent en ce moment : le nombre est écrit sur le bouton. */
const extraCount = $derived(
	[
		filters.noteMax !== null,
		filters.type !== null,
		filters.pays !== null,
		filters.sansCourse,
		filters.dans3Mois,
	].filter(Boolean).length,
);

type Dot = "full" | "half" | "empty";

/** 5 pastilles à partir de la note (elle reste aussi écrite à côté). */
function dots(note: number | null): Dot[] {
	return [0, 1, 2, 3, 4].map((index) => {
		if (note === null || note < index + 0.5) return "empty";
		if (note < index + 1) return "half";
		return "full";
	});
}

onMount(() => {
	filters = parseFilters(new URLSearchParams(window.location.search));
	today = todayInParis();
	moreOpen = extraCount > 0;
	ready = true;
});

$effect(() => {
	if (!ready) return;
	const query = serializeFilters(filters).toString();
	const url = `${window.location.pathname}${query ? `?${query}` : ""}`;
	window.history.replaceState(null, "", url);
});
</script>

{#if ready}
	<form class="filters" aria-label="Filtrer les courses" onsubmit={(event) => event.preventDefault()}>
		<fieldset>
			<legend class="visually-hidden">Format</legend>
			{#each [["", "Tous"], ["solo", "Solo"], ["duo", "Duo"], ["equipe", "Équipe"]] as [value, label] (value)}
				<label class="segment">
					<input
						type="radio"
						name="format"
						{value}
						checked={(filters.format ?? "") === value}
						onchange={() => (filters.format = (value || null) as CatalogueFilters["format"])}
					/>
					{label}
				</label>
			{/each}
		</fieldset>

		<label class="field">
			Trier par
			<select
				value={filters.tri}
				onchange={(event) => (filters.tri = event.currentTarget.value as CatalogueFilters["tri"])}
			>
				<option value="date">Prochaine date</option>
				<option value="difficulte">Difficulté croissante</option>
			</select>
		</label>

		<details bind:open={moreOpen}>
			<summary>Plus de filtres{extraCount > 0 ? ` (${extraCount})` : ""}</summary>
			<div class="more">
		<label class="field">
			Difficulté maximale
			<select
				value={filters.noteMax === null ? "" : String(filters.noteMax)}
				onchange={(event) => {
					const value = event.currentTarget.value;
					filters.noteMax = value ? Number(value) : null;
				}}
			>
				<option value="">Toutes</option>
				{#each [1, 2, 3, 4, 5] as max (max)}
					<option value={String(max)}>Jusqu'à {max}/5</option>
				{/each}
			</select>
		</label>

		<label class="field">
			Type
			<select
				value={filters.type ?? ""}
				onchange={(event) => (filters.type = (event.currentTarget.value || null) as CatalogueFilters["type"])}
			>
				<option value="">Tous</option>
				<option value="hybride">Hybride</option>
				<option value="obstacles">Course à obstacles</option>
			</select>
		</label>

		<label class="field">
			Pays
			<select
				value={filters.pays ?? ""}
				onchange={(event) => (filters.pays = (event.currentTarget.value || null) as CatalogueFilters["pays"])}
			>
				<option value="">Tous</option>
				{#each COUNTRY_VALUES as code (code)}
					<option value={code}>{COUNTRY_LABELS[code]}</option>
				{/each}
			</select>
		</label>

		<label class="choice">
			<input type="checkbox" checked={filters.sansCourse} onchange={(event) => (filters.sansCourse = event.currentTarget.checked)} />
			Sans course à pied
		</label>

		<label class="choice">
			<input type="checkbox" checked={filters.dans3Mois} onchange={(event) => (filters.dans3Mois = event.currentTarget.checked)} />
			Date dans les 3 mois
		</label>
			</div>
		</details>
	</form>
{/if}

<p class="count" aria-live="polite">{visible.length} {visible.length > 1 ? "courses" : "course"}</p>

<ul class="cards">
	{#each visible as race (race.slug)}
		{@const next = nextEvent(race, today)}
		<li class="card">
			<RacePhoto slug={race.slug} {base} />
			<div class="body">
				<h2><a href={withBase(base, `/courses/${race.slug}/`)}>{race.nom}</a></h2>
				<p class="meta">{race.duree}</p>
				{#if race.noteGlobale === null}
					<p class="global pending">Note à venir — règlement non public</p>
				{:else}
					<p class="global">
						<span class="global-value">{formatNote(race.noteGlobale)}</span><span class="global-max">/5</span>
						<span class="visually-hidden">de difficulté globale</span>
						<span class="dots" aria-hidden="true">
							{#each dots(race.noteGlobale) as dot, index (index)}
								<i class={dot}></i>
							{/each}
						</span>
					</p>
				{/if}
				<ul class="badges" aria-label="Formats de participation">
					{#each race.formats as format (format)}
						<li>{FORMAT_LABELS[format]}</li>
					{/each}
					{#if race.typeCourse === "obstacles"}
						<li>Course à obstacles</li>
					{/if}
				</ul>
				<p class="next">
					{#if next}
						<strong>{formatEventDates(next)}</strong><br />{next.ville} ({COUNTRY_LABELS[next.pays]})
					{:else}
						Pas de date annoncée
					{/if}
				</p>
			</div>
		</li>
	{:else}
		<li class="no-result">Aucune course ne correspond à ces filtres.</li>
	{/each}
</ul>

<style>
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2) var(--space-4);
		align-items: center;
	}

	fieldset {
		display: flex;
		min-inline-size: 0;
		margin: 0;
		padding: 3px;
		border: 2px solid var(--color-line);
		border-radius: var(--radius-button);
	}

	/* Format : un seul bloc, la case choisie est pleine */
	.segment {
		position: relative;
		display: inline-flex;
		align-items: center;
		min-height: var(--tap-min);
		padding-inline: var(--space-3);
		border-radius: calc(var(--radius-button) - 3px);
		font-weight: 600;
		cursor: pointer;
	}

	.segment input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}

	.segment:has(:checked) {
		background: var(--color-duo-bg);
		color: var(--color-duo-text);
	}

	.segment:has(:focus-visible) {
		outline: 3px solid var(--color-focus);
		outline-offset: 3px;
	}

	.field {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		color: var(--color-text-muted);
	}

	select {
		min-height: var(--tap-min);
		padding: var(--space-1) var(--space-2);
		border: 2px solid var(--color-line);
		border-radius: var(--radius-button);
		background: var(--color-surface);
		color: var(--color-text);
		font: inherit;
		font-weight: 600;
	}

	details {
		flex: 1 1 10rem;
	}

	details[open] {
		flex-basis: 100%;
	}

	summary {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap-min);
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 0.25em;
		cursor: pointer;
	}

	.more {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2) var(--space-4);
		padding: var(--space-3);
		border-radius: var(--radius);
		background: var(--color-surface);
	}

	.more select {
		background: var(--color-bg);
	}

	.choice {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-min);
		cursor: pointer;
	}

	.choice input {
		width: 1.25rem;
		height: 1.25rem;
		accent-color: var(--color-title-a);
	}

	.count {
		margin: var(--space-3) 0;
		color: var(--color-text-muted);
	}

	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(17rem, 100%), 1fr));
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.card {
		position: relative;
		display: grid;
		grid-template-rows: auto 1fr;
		overflow: hidden;
		border-radius: var(--radius);
		background: var(--color-surface);
	}

	.body {
		display: grid;
		grid-template-rows: auto auto 1fr auto auto;
		gap: var(--space-1);
		padding: var(--space-3);
	}

	h2 {
		margin: 0;
		font-size: 1.5rem;
	}

	/* Toute la carte est cliquable. */
	h2 a {
		text-decoration: none;

		&::after {
			content: "";
			position: absolute;
			inset: 0;
			border-radius: var(--radius);
		}
	}

	.card:hover h2 a {
		text-decoration: underline;
	}

	h2 a:focus-visible {
		outline: none;

		&::after {
			outline: 3px solid var(--color-focus);
			outline-offset: -3px;
		}
	}

	.meta,
	.next {
		margin: 0;
		color: var(--color-text-muted);
	}

	.next strong {
		color: var(--color-text);
	}

	.global {
		display: flex;
		align-items: center;
		margin: var(--space-1) 0;
	}

	.global-value {
		font-family: var(--font-title);
		font-size: 2.25rem;
		font-weight: 800;
		line-height: 1;
		letter-spacing: -0.04em;
	}

	.global-max {
		align-self: flex-end;
	}

	.global.pending {
		color: var(--color-text-muted);
	}

	.dots {
		display: inline-flex;
		gap: 5px;
		margin-left: auto;
	}

	.dots i {
		width: 14px;
		height: 14px;
		border-radius: 50%;
		background: var(--color-title-b);
	}

	.dots i.empty {
		background: transparent;
		box-shadow: inset 0 0 0 1.5px var(--color-line);
	}

	.dots i.half {
		background: linear-gradient(90deg, var(--color-title-b) 50%, transparent 50%);
		box-shadow: inset 0 0 0 1.5px var(--color-title-b);
	}

	.badges {
		display: flex;
		flex-wrap: wrap;
		margin: 0;
		padding: 0;
		font-weight: 600;
		list-style: none;
	}

	.badges li + li::before {
		content: "·" / "";
		margin-inline: var(--space-2);
		color: var(--color-title-b);
	}

	/* Téléphone : une ligne par course, photo à gauche, pour tout voir vite. */
	@media (max-width: 39.99rem) {
		.card {
			grid-template-columns: 7.5rem 1fr;
			grid-template-rows: 1fr;
		}

		.card > :global(:first-child) {
			height: 100%;
			min-height: 100%;
			aspect-ratio: auto;
			object-fit: cover;
		}

		.body {
			padding: var(--space-2) var(--space-3);
		}

		h2 {
			font-size: 1.25rem;
		}

		.global {
			margin: 0;
		}

		.global-value {
			font-size: 1.625rem;
		}

		.dots i {
			width: 11px;
			height: 11px;
		}
	}

	.no-result {
		grid-column: 1 / -1;
		padding-block: var(--space-4);
	}
</style>
