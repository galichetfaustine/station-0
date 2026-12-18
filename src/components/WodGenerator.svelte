<script lang="ts">
// Îlot du WOD (US3.3, US3.6) : une machine à quatre cases. Le tirage vit dans src/lib/wod.ts.
// La graine et les verrous vivent dans l'adresse : le même lien redonne la même séance.
import { onDestroy, onMount, tick } from "svelte";
import type { Exercise, WodConfig } from "../lib/schemas";
import { generateWod, type WodSession } from "../lib/wod";
import {
	challengeText,
	describeSession,
	EQUIPMENT_LABEL,
	FORMAT_HINT,
	FORMAT_LABEL,
	LEVEL_LABEL,
	locksFromSelection,
	MIX,
	parseWodSearch,
	seedFromBytes,
	serializeWodSearch,
	toGeneratorLocks,
	type WodAddressLocks,
	type WodRaceOption,
	type WodSelection,
} from "../lib/wod-page";
import WodTimer from "./WodTimer.svelte";

interface Props {
	exercises: Exercise[];
	races: WodRaceOption[];
	config: WodConfig;
}

const { exercises, races, config }: Props = $props();

type ReelKey = "cap" | "course" | "equipment" | "format";
interface Option {
	value: string;
	label: string;
	hint?: string;
}

/** Certaines graines ne donnent aucune séance : la machine en essaie d'autres avant d'abandonner. */
const MAX_TRIES = 25;
const SPIN_STEP_MS = 80;

const reels: { key: ReelKey; label: string; options: Option[] }[] = $derived([
	{
		key: "course",
		label: "Course",
		options: [
			{ value: MIX, label: "Mix", hint: "Toutes les courses" },
			...races.map((race) => ({ value: race.slug, label: race.nom })),
		],
	},
	{
		key: "format",
		label: "Format",
		options: Object.entries(FORMAT_LABEL).map(([value, label]) => ({
			value,
			label,
			hint: FORMAT_HINT[value as keyof typeof FORMAT_HINT],
		})),
	},
	{
		key: "equipment",
		label: "Matériel",
		options: Object.entries(EQUIPMENT_LABEL).map(([value, label]) => ({
			value,
			label,
		})),
	},
	{
		key: "cap",
		label: "Durée",
		options: [
			{ value: "15", label: "15 min" },
			{ value: "20", label: "20 min" },
		],
	},
]);

let ready = $state(false);
/** Valeurs gardées. Chaîne vide = la machine choisit. */
let kept = $state<WodSelection>({
	cap: "",
	course: "",
	level: "debutant",
	equipment: "",
	format: "",
});
let open = $state<ReelKey | null>(null);
let session = $state<WodSession | null>(null);
let error = $state(false);
let shareHref = $state("");
let shareMessage = $state("");
let finishedRounds = $state<number | null>(null);
/** Cases encore en train de tourner, et pas de l'animation. */
let spinning = $state<ReelKey[]>([]);
let spinStep = $state(0);
let spinTimer: ReturnType<typeof setInterval> | undefined;

const consignes = $derived(
	new Map(exercises.map((exercise) => [exercise.id, exercise.consigne])),
);
const brief = $derived(
	session ? describeSession(session, races, consignes) : null,
);
const openReel = $derived(reels.find((reel) => reel.key === open) ?? null);

function slugs(): string[] {
	return races.map((race) => race.slug);
}

function freshSeed(): string {
	// Nouvelle graine : l'API du navigateur. La séance ne dépend ensuite que de cette graine.
	const bytes = new Uint8Array(8);
	crypto.getRandomValues(bytes);
	return seedFromBytes(bytes);
}

/** Ce que la machine a tiré pour une case, ou une chaîne vide avant le premier tirage. */
function drawn(key: ReelKey): string {
	if (!session) return "";
	if (key === "cap") return String(session.timeCapMin);
	if (key === "course") return session.race;
	if (key === "equipment") return session.equipment;
	return session.format;
}

function faceOf(reel: (typeof reels)[number], index: number): string {
	if (spinning.includes(reel.key)) {
		return (
			reel.options[(spinStep + index * 2) % reel.options.length]?.label ?? "?"
		);
	}
	const value = kept[reel.key] || drawn(reel.key);
	return reel.options.find((option) => option.value === value)?.label ?? "?";
}

function toggleKeep(key: ReelKey) {
	kept[key] = kept[key] ? "" : drawn(key);
}

function choose(key: ReelKey, value: string) {
	kept[key] = value;
}

function draw(seed: string, locks: WodAddressLocks): boolean {
	const result = generateWod({
		seed,
		exercises,
		races: slugs(),
		config,
		locks: toGeneratorLocks(locks),
	});
	session = result.ok ? result.session : null;
	error = !result.ok;
	shareMessage = "";
	finishedRounds = null;
	const query = serializeWodSearch({ seed, locks }).toString();
	const nextUrl = `${window.location.pathname}${query ? `?${query}` : ""}`;
	const current = `${window.location.pathname}${window.location.search}`;
	if (nextUrl !== current) window.history.replaceState(null, "", nextUrl);
	shareHref = window.location.href;
	return result.ok;
}

async function reveal(locks: WodAddressLocks) {
	for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
		if (draw(freshSeed(), locks)) break;
	}
	await tick();
	document.getElementById(session ? "seance-titre" : "seance-erreur")?.focus();
}

function stopSpin() {
	clearInterval(spinTimer);
	spinning = [];
}

function pull() {
	if (!ready || spinning.length > 0) return;
	open = null;
	const locks = locksFromSelection(kept, slugs());
	const free = reels.map((reel) => reel.key).filter((key) => !kept[key]);
	const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	if (calm || free.length === 0) {
		void reveal(locks);
		return;
	}
	spinning = free;
	spinStep = 0;
	spinTimer = setInterval(() => {
		spinStep += 1;
		// Les cases s'arrêtent ensemble sur le résultat, après une petite seconde de suspense.
		if (spinStep * SPIN_STEP_MS < 900) return;
		stopSpin();
		void reveal(locks);
	}, SPIN_STEP_MS);
}

async function challenge() {
	if (!session) return;
	const text = challengeText(session, races, finishedRounds ?? 0);
	try {
		if (navigator.share) {
			await navigator.share({ text, url: shareHref });
			return;
		}
		await navigator.clipboard.writeText(`${text} ${shareHref}`);
		shareMessage = "Défi copié. Colle-le dans un message.";
	} catch (reason) {
		// Partage refermé par la personne : rien à dire.
		if (reason instanceof DOMException && reason.name === "AbortError") return;
		shareMessage = "Copie l'adresse de la page pour envoyer le défi.";
	}
}

onMount(() => {
	const parsed = parseWodSearch(
		new URLSearchParams(window.location.search),
		slugs(),
	);
	kept = {
		cap: parsed.locks.timeCapMin ? String(parsed.locks.timeCapMin) : "",
		course: parsed.locks.race ?? "",
		level: parsed.locks.level,
		equipment: parsed.locks.equipment ?? "",
		format: parsed.locks.format ?? "",
	};
	if (parsed.seed) draw(parsed.seed, parsed.locks);
	ready = true;
});

onDestroy(() => clearInterval(spinTimer));
</script>

<div class="machine" aria-busy={spinning.length > 0}>
	<fieldset class="levels">
		<legend>Ton niveau</legend>
		{#each Object.entries(LEVEL_LABEL) as [value, label], index (value)}
			<label class="level">
				<input type="radio" name="niveau" {value} bind:group={kept.level} />
				<span class="flames" aria-hidden="true">{"🔥".repeat(index + 1)}</span>
				{label}
			</label>
		{/each}
	</fieldset>

	<div class="reels">
		{#each reels as reel, index (reel.key)}
			{@const isKept = kept[reel.key] !== ""}
			{@const face = faceOf(reel, index)}
			<div class="reel" class:kept={isKept} class:spin={spinning.includes(reel.key)} data-reel={reel.key}>
				<button
					class="face"
					type="button"
					aria-expanded={open === reel.key}
					aria-controls="choix"
					disabled={!ready || spinning.length > 0}
					onclick={() => (open = open === reel.key ? null : reel.key)}
				>
					<span class="reel-label">{reel.label}</span>
					<span class="value" class:unknown={face === "?"}>
						{#if face === "?"}
							<span aria-hidden="true">?</span><span class="visually-hidden">Surprise</span>
						{:else}{face}{/if}
					</span>
				</button>
				<button
					class="keep"
					type="button"
					disabled={!ready || spinning.length > 0 || (!isKept && !drawn(reel.key))}
					onclick={() => toggleKeep(reel.key)}
				>
					<span aria-hidden="true">{isKept ? "🔒" : "🔓"}</span>
					{isKept ? "Gardé" : "Garder"}<span class="visually-hidden"> : {reel.label}</span>
				</button>
			</div>
		{/each}
	</div>

	<div id="choix">
		{#if openReel}
			<fieldset class="choices">
				<legend>{openReel.label}</legend>
				{#each [{ value: "", label: "Surprise", hint: "La machine choisit" }, ...openReel.options] as option (option.value)}
					<label class="chip">
						<input
							type="radio"
							name={`choix-${openReel.key}`}
							value={option.value}
							checked={kept[openReel.key] === option.value}
							onchange={() => open && choose(open, option.value)}
						/>
						<span>{option.label}{#if option.hint}<small>{option.hint}</small>{/if}</span>
					</label>
				{/each}
			</fieldset>
		{/if}
	</div>

	<button
		class={session ? "secondary pull" : "button pull"}
		type="button"
		disabled={!ready || spinning.length > 0}
		onclick={pull}
	>
		{spinning.length > 0 ? "Ça tourne…" : session ? "Relancer la machine" : "Tirer ma séance"}
	</button>
</div>

{#if error}
	<p id="seance-erreur" class="error" tabindex="-1" role="alert">
		Aucune séance ne va avec ces choix. Libère une case, puis relance.
	</p>
{/if}

{#if session && brief && spinning.length === 0}
	{#key session.seed}
		<section id="seance" aria-labelledby="seance-titre">
			<h2 id="seance-titre" class="section-title alt" tabindex="-1">Ta séance</h2>
			<ul class="facts" aria-label="Résumé de la séance">
				{#each brief.facts as fact (fact.label)}
					<li>{fact.value}</li>
				{/each}
			</ul>
			<p class="detail">{brief.detail}</p>

			<ol class="cards">
				{#each brief.steps as step, index (step.label)}
					<li style={`--order: ${index}`}>
						<svg viewBox="0 0 300 120" preserveAspectRatio="none" aria-hidden="true">
							<path d="M0 70 C 60 20, 110 25, 160 62 S 260 95, 300 48" />
							<path d="M0 88 C 70 52, 120 48, 170 78 S 262 96, 300 70" />
						</svg>
						<p class="volume">{step.volume}</p>
						<p class="name">{step.nom}</p>
						{#if step.consigne}
							<details>
								<summary>Comment faire</summary>
								<p class="consigne">{step.consigne}</p>
							</details>
						{/if}
					</li>
				{/each}
			</ol>

			<p class="detail">{brief.warmup}</p>
			<WodTimer
				{session}
				onstart={() => (finishedRounds = null)}
				onfinish={(rounds) => (finishedRounds = rounds)}
			/>

			{#if finishedRounds !== null}
				<div class="bravo" role="status">
					<div class="confetti" aria-hidden="true">
						{#each { length: 24 } as _, piece (piece)}<i style={`--i: ${piece}`}></i>{/each}
					</div>
					<p class="bravo-title">Bravo, c'est fait !</p>
					<p>
						{finishedRounds > 0
							? `${finishedRounds} ${finishedRounds > 1 ? "tours" : "tour"} au compteur.`
							: "Séance terminée."}
						Qui fera mieux ?
					</p>
				</div>
			{/if}

			<div class="share">
				<button class="secondary" type="button" onclick={challenge}>Défie un ami</button>
				<p class="hint">Il recevra exactement la même séance. Rien n'est enregistré.</p>
				{#if shareMessage}<p role="status">{shareMessage}</p>{/if}
			</div>
		</section>
	{/key}
{/if}

<style>
	.machine,
	section {
		display: grid;
		gap: var(--space-4);
		max-width: 44rem;
	}

	section {
		margin-top: var(--space-5);
	}

	fieldset {
		min-inline-size: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		margin-bottom: var(--space-2);
		padding: 0;
		font-weight: 700;
	}

	input[type="radio"] {
		position: absolute;
		opacity: 0;
		width: 1px;
		height: 1px;
	}

	/* Niveau : trois grosses pastilles */
	.levels {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: var(--space-2);
	}

	.level {
		position: relative;
		display: grid;
		justify-items: center;
		align-content: center;
		gap: var(--space-1);
		min-height: 4.5rem;
		padding: var(--space-2) var(--space-1);
		border: 2px solid var(--color-line);
		border-radius: var(--radius);
		font-size: 0.875rem;
		font-weight: 700;
		text-align: center;
		cursor: pointer;
	}

	.level:has(:checked) {
		border-color: var(--color-time-bg);
		background: var(--color-time-bg);
		color: var(--color-time-text);
	}

	.level:has(:focus-visible),
	.chip:has(:focus-visible) {
		outline: 3px solid var(--color-text);
		outline-offset: 3px;
	}

	.flames {
		font-size: 1.125rem;
		line-height: 1;
	}

	/* Les quatre cases de la machine */
	.reels {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: var(--space-2);
	}

	.reel {
		display: grid;
		grid-template-rows: 1fr auto;
		min-height: 9.5rem;
		overflow: hidden;
		border: 2px solid var(--color-title-a);
		border-radius: var(--radius);
		background: var(--color-surface);
	}

	.reel button {
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}

	.reel button:disabled {
		cursor: default;
	}

	.reel button:focus-visible {
		outline-offset: -5px;
	}

	.face {
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		gap: var(--space-2);
		padding: var(--space-3) var(--space-3) var(--space-2);
		text-align: left;
	}

	.reel-label {
		color: var(--color-text-muted);
		font-size: 0.875rem;
		font-weight: 600;
	}

	.value {
		font-family: var(--font-title);
		font-size: clamp(1.25rem, 5.5vw, 1.875rem);
		font-weight: 800;
		line-height: 1.05;
		letter-spacing: -0.03em;
	}

	.value.unknown {
		color: var(--color-title-b);
		font-size: 3.5rem;
		line-height: 0.9;
	}

	.keep {
		min-height: var(--tap-min);
		padding: var(--space-1) var(--space-3);
		border-top: 1px solid var(--color-line) !important;
		font-size: 0.875rem !important;
		font-weight: 700 !important;
		text-align: left;
	}

	.keep:disabled {
		visibility: hidden;
	}

	.reel.kept {
		border-color: var(--color-time-bg);
		background: var(--color-time-bg);
		color: var(--color-time-text);
	}

	.reel.kept .reel-label {
		color: inherit;
	}

	.reel.kept .keep {
		border-top-color: currentColor !important;
	}

	.reel.kept button:focus-visible {
		outline-color: var(--color-time-text);
	}

	.reel.spin .value {
		animation: roll 160ms linear infinite;
	}

	@keyframes roll {
		from {
			transform: translateY(-35%);
			opacity: 0.35;
		}

		to {
			transform: translateY(35%);
			opacity: 0.9;
		}
	}

	#choix:empty {
		display: none;
	}

	.choices {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.chip {
		position: relative;
		display: inline-flex;
		align-items: center;
		min-height: var(--tap-min);
		padding: var(--space-2) var(--space-3);
		border: 2px solid var(--color-line);
		border-radius: var(--radius-button);
		font-weight: 700;
		line-height: 1.2;
		cursor: pointer;
	}

	.chip small {
		display: block;
		font-weight: 400;
	}

	.chip:has(:checked) {
		border-color: var(--color-duo-bg);
		background: var(--color-duo-bg);
		color: var(--color-duo-text);
	}

	.pull {
		width: 100%;
		min-height: 3.75rem;
		font-size: 1.125rem;
	}

	.secondary {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: var(--tap-min);
		padding: var(--space-2) var(--space-4);
		border: 2px solid var(--color-line);
		border-radius: var(--radius-button);
		background: transparent;
		color: var(--color-text);
		font: inherit;
		font-weight: 700;
		cursor: pointer;
	}

	/* La séance */
	p {
		margin: 0;
	}

	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-3);
		margin: 0;
		padding: 0;
		font-weight: 700;
		list-style: none;
	}

	.facts li + li::before {
		content: "· " / "";
		color: var(--color-title-b);
	}

	.detail,
	.hint {
		color: var(--color-text-muted);
	}

	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(14rem, 100%), 1fr));
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.cards li {
		--wave: var(--color-band-bg);
		position: relative;
		display: grid;
		align-content: start;
		gap: var(--space-1);
		min-height: 11rem;
		padding: var(--space-3);
		overflow: hidden;
		border-radius: var(--radius);
		background: var(--color-time-bg);
		color: var(--color-time-text);
		animation: deal 420ms cubic-bezier(0.2, 0.8, 0.3, 1.2) backwards;
		animation-delay: calc(var(--order) * 110ms);
	}

	.cards li:nth-child(even) {
		--wave: var(--color-time-bg);
		background: var(--color-band-bg);
		color: var(--color-band-text);
	}

	@keyframes deal {
		from {
			transform: translateY(2rem) rotate(-4deg);
		}
	}

	.cards svg {
		position: absolute;
		inset: auto 0 0;
		width: 100%;
		height: 38%;
		fill: none;
		stroke: var(--wave);
		stroke-width: 3;
		opacity: 0.55;
	}

	.cards path {
		vector-effect: non-scaling-stroke;
	}

	.cards p,
	.cards details {
		position: relative;
	}

	.volume {
		font-family: var(--font-title);
		font-size: clamp(2rem, 8vw, 2.5rem);
		font-weight: 800;
		line-height: 1;
		letter-spacing: -0.04em;
	}

	.name {
		font-size: 1.125rem;
		font-weight: 700;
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

	.cards li :focus-visible {
		outline-color: currentColor;
	}

	/* Le texte déplié passe au-dessus des vagues, sur un fond plein. */
	details[open] .consigne {
		background: inherit;
	}

	.cards li:has(details[open]) svg {
		display: none;
	}

	.bravo {
		position: relative;
		display: grid;
		gap: var(--space-1);
		padding: var(--space-4) var(--space-3);
		overflow: hidden;
		border-radius: var(--radius);
		background: var(--color-band-bg);
		color: var(--color-band-text);
		text-align: center;
	}

	.bravo-title {
		font-family: var(--font-title);
		font-size: clamp(1.75rem, 7vw, 2.5rem);
		font-weight: 800;
		line-height: 1.1;
		letter-spacing: -0.04em;
	}

	.bravo p {
		position: relative;
	}

	.confetti i {
		position: absolute;
		top: -1rem;
		left: calc(mod(var(--i) * 41, 100) * 1%);
		width: 0.5rem;
		height: 0.875rem;
		background: var(--color-time-bg);
		animation: fall 1.6s ease-in calc(var(--i) * 45ms) 2 both;
	}

	.confetti i:nth-child(even) {
		background: var(--color-duo-bg);
	}

	@keyframes fall {
		to {
			transform: translateY(14rem) rotate(540deg);
		}
	}

	.share {
		display: grid;
		justify-items: start;
		gap: var(--space-2);
	}

	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	@media (min-width: 48rem) {
		.reels {
			grid-template-columns: repeat(4, 1fr);
		}

		.value {
			font-size: 1.375rem;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.cards li,
		.reel.spin .value {
			animation: none;
		}

		.confetti {
			display: none;
		}
	}
</style>
