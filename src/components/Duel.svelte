<script lang="ts">
// Îlot du duel (US1.9). Le calcul est dans src/lib/compare.ts.
import { onMount } from "svelte";
import { formatNote } from "../lib/bareme";
import { nextEvent } from "../lib/catalogue";
import {
	type CompareRace,
	type DuelSelection,
	duelRows,
	parseDuel,
	pickRace,
	verdict,
} from "../lib/compare";
import { COUNTRY_LABELS, formatEventDates, todayInParis } from "../lib/dates";
import { withBase } from "../lib/paths";
import { FORMAT_LABELS } from "../lib/race-page";
import RacePhoto from "./RacePhoto.svelte";

interface Props {
	races: CompareRace[];
	base: string;
	buildDate: string;
	fallback: DuelSelection;
}
const { races, base, buildDate, fallback }: Props = $props();

type Side = "a" | "b";
const SIDES: Side[] = ["a", "b"];

// Le rendu au build montre le duel par défaut ; l'adresse est lue dans le navigateur.
// svelte-ignore state_referenced_locally
let duel = $state<DuelSelection>(fallback);
let open = $state<Side | null>(null);
let ready = $state(false);
// svelte-ignore state_referenced_locally
let today = $state(buildDate);

const find = (slug: string) =>
	races.find((race) => race.slug === slug) as CompareRace;
const a = $derived(find(duel.a));
const b = $derived(find(duel.b));
const pair = $derived({ a, b });
const rows = $derived(duelRows(a, b));

const facts = $derived(
	[
		{ label: "Durée", of: (race: CompareRace) => race.duree },
		{ label: "À courir", of: (race: CompareRace) => race.distance },
		{
			label: "Épreuves",
			of: (race: CompareRace) =>
				race.stations === null ? "Non détaillé" : String(race.stations),
		},
		{
			label: "Se fait en",
			of: (race: CompareRace) =>
				race.formats.map((format) => FORMAT_LABELS[format]).join(", "),
		},
		{
			label: "Prochaine date",
			of: (race: CompareRace) => {
				const next = nextEvent(race, today);
				return next
					? `${formatEventDates(next)}, ${next.ville} (${COUNTRY_LABELS[next.pays]})`
					: "Pas de date annoncée";
			},
		},
	].map(({ label, of }) => ({ label, a: of(a), b: of(b) })),
);

function choose(side: Side, slug: string) {
	duel = pickRace(duel, side, slug);
	open = null;
	const query = new URLSearchParams({ ...duel }).toString();
	window.history.replaceState(null, "", `${window.location.pathname}?${query}`);
	document.getElementById(`coin-${side}`)?.focus();
}

const width = (note: number | null) => `${((note ?? 0) / 5) * 100}%`;

onMount(() => {
	duel = parseDuel(
		new URLSearchParams(window.location.search),
		races.map((race) => race.slug),
		fallback,
	);
	today = todayInParis();
	ready = true;
});
</script>

<div class="ring">
	{#each SIDES as side (side)}
		<button
			id={`coin-${side}`}
			class="corner {side}"
			type="button"
			disabled={!ready}
			aria-expanded={open === side}
			aria-controls="choix-course"
			onclick={() => (open = open === side ? null : side)}
		>
			<RacePhoto slug={pair[side].slug} {base} eager />
			<span class="corner-name">{pair[side].nom}</span>
			<span class="change">Changer</span>
		</button>
	{/each}
	<span class="vs" aria-hidden="true">VS</span>
</div>

<div id="choix-course">
	{#if open}
		{@const side = open}
		<fieldset>
			<legend>Choisis une course</legend>
			<div class="roster">
				{#each races as race (race.slug)}
					<button type="button" aria-pressed={pair[side].slug === race.slug} onclick={() => choose(side, race.slug)}>
						<RacePhoto slug={race.slug} {base} />
						<span>{race.nom}</span>
					</button>
				{/each}
			</div>
		</fieldset>
	{/if}
</div>

<p class="verdict" aria-live="polite">{verdict(a, b)}</p>

<section aria-labelledby="difficulte">
	<h2 id="difficulte" class="section-title">Difficulté</h2>
	<ul class="bars">
		{#each rows as row (row.label)}
			<li>
				<span class="row-label">{row.label}</span>
				<span class="note"><span class="visually-hidden">{a.nom} : </span>{formatNote(row.a)}</span>
				<span class="bar a" aria-hidden="true"><i style:width={width(row.a)}></i></span>
				<span class="bar b" aria-hidden="true"><i style:width={width(row.b)}></i></span>
				<span class="note end"><span class="visually-hidden">{b.nom} : </span>{formatNote(row.b)}</span>
			</li>
		{/each}
	</ul>
	<p class="hint">Notes sur 5. Plus la barre est longue, plus c'est dur.</p>
</section>

<section aria-labelledby="reperes">
	<h2 id="reperes" class="section-title alt">Les repères</h2>
	<dl>
		{#each facts as fact (fact.label)}
			<div>
				<dt>{fact.label}</dt>
				<dd><span class="visually-hidden">{a.nom} : </span>{fact.a}</dd>
				<dd><span class="visually-hidden">{b.nom} : </span>{fact.b}</dd>
			</div>
		{/each}
	</dl>
	<div class="links">
		{#each SIDES as side (side)}
			<a class="arrow-link" href={withBase(base, `/courses/${pair[side].slug}/`)}>{pair[side].nom}</a>
		{/each}
	</div>
</section>

<style>
	.ring,
	section,
	#choix-course,
	.verdict {
		max-width: 52rem;
	}

	.ring {
		position: relative;
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-2);
	}

	button {
		display: grid;
		padding: 0;
		overflow: hidden;
		border: 0;
		border-radius: var(--radius);
		background: var(--color-surface);
		color: var(--color-text);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}

	.corner {
		grid-template-rows: auto 1fr auto;
	}

	.corner.a {
		background: var(--color-time-bg);
		color: var(--color-time-text);
	}

	.corner.b {
		background: var(--color-band-bg);
		color: var(--color-band-text);
	}

	.corner-name {
		padding: var(--space-3) var(--space-3) 0;
		font-family: var(--font-title);
		font-size: clamp(1.25rem, 5vw, 2rem);
		font-weight: 800;
		line-height: 1.05;
		letter-spacing: -0.04em;
	}

	.change {
		padding: var(--space-2) var(--space-3) var(--space-3);
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 0.25em;
	}

	.vs {
		position: absolute;
		top: 0;
		left: 50%;
		display: grid;
		place-items: center;
		width: 3.5rem;
		aspect-ratio: 1;
		margin-top: calc(16.6% - 1.75rem);
		border-radius: 50%;
		background: var(--color-bg);
		font-family: var(--font-title);
		font-size: 1.25rem;
		font-weight: 800;
		transform: translateX(-50%) rotate(-8deg);
	}

	fieldset {
		min-inline-size: 0;
		margin: var(--space-4) 0 0;
		padding: 0;
		border: 0;
	}

	legend {
		margin-bottom: var(--space-2);
		padding: 0;
		font-weight: 700;
	}

	.roster {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr));
		gap: var(--space-2);
	}

	.roster button {
		align-content: start;
		border: 2px solid var(--color-line);
		font-weight: 700;
		line-height: 1.2;
	}

	.roster button > span:last-child {
		padding: var(--space-2);
	}

	.roster [aria-pressed="true"] {
		border-color: var(--color-duo-bg);
		background: var(--color-duo-bg);
		color: var(--color-duo-text);
	}

	.verdict {
		margin: var(--space-4) 0 0;
		font-family: var(--font-title);
		font-size: clamp(1.375rem, 5vw, 2rem);
		font-weight: 700;
		line-height: 1.15;
		letter-spacing: -0.03em;
		text-wrap: balance;
	}

	section {
		margin-top: var(--space-5);
	}

	.bars {
		display: grid;
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.bars li {
		display: grid;
		grid-template-columns: 2.25rem 1fr 1fr 2.25rem;
		gap: var(--space-1) 3px;
		align-items: center;
	}

	.row-label {
		grid-column: 1 / -1;
		font-weight: 600;
		text-align: center;
	}

	.note {
		font-family: var(--font-title);
		font-size: 1.25rem;
		font-weight: 800;
	}

	.end {
		text-align: right;
	}

	.bar {
		display: flex;
		height: 1.25rem;
		background: var(--color-surface);
	}

	.bar.a {
		justify-content: flex-end;
	}

	.bar i {
		transition: width 400ms ease-out;
	}

	.bar.a i {
		background: var(--color-time-bg);
	}

	.bar.b i {
		background: var(--color-band-bg);
	}

	.hint {
		color: var(--color-text-muted);
	}

	dl {
		margin: 0;
		border-bottom: 1px solid var(--color-line);
	}

	dl div {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-1) var(--space-3);
		padding-block: var(--space-3);
		border-top: 1px solid var(--color-line);
	}

	dt {
		grid-column: 1 / -1;
		color: var(--color-text-muted);
		font-size: 0.875rem;
	}

	dd {
		margin: 0;
		font-weight: 700;
	}

	.links {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-3);
		margin-top: var(--space-3);
		font-weight: 700;
	}

	.links a {
		padding-block: var(--space-2);
		min-height: var(--tap-min);
	}

	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	@media (prefers-reduced-motion: reduce) {
		.bar i {
			transition: none;
		}
	}
</style>
