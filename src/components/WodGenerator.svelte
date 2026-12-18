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
let picker = $state<HTMLDialogElement>();
/** Séance en cours : le minuteur prend l'écran. */
let playing = $state(false);
/** Change pour remettre le minuteur à zéro. */
let round = $state(0);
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
/** Un seul écran à la fois : la machine, la séance, le jeu, la fin. */
const stage = $derived(
	!session || spinning.length > 0
		? "machine"
		: finishedRounds !== null
			? "done"
			: playing
				? "play"
				: "session",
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

function openPicker(key: ReelKey) {
	open = key;
	picker?.showModal();
}

function choose(value: string) {
	if (open) kept[open] = value;
	picker?.close();
}

function stop() {
	playing = false;
	finishedRounds = null;
	round += 1;
}

/** Retour à la machine, avec les cases gardées. */
function restart() {
	stop();
	session = null;
	shareMessage = "";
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
	playing = false;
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
	playing = false;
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

<div class="game" data-stage={stage} aria-busy={spinning.length > 0}>
	<h1 class:visually-hidden={stage !== "machine"}>Tire ton <span>WOD.</span></h1>

	{#if stage === "machine"}
		<fieldset class="levels">
			<legend class="visually-hidden">Ton niveau</legend>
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
				<button
					class="reel"
					class:kept={isKept}
					class:spin={spinning.includes(reel.key)}
					data-reel={reel.key}
					type="button"
					aria-haspopup="dialog"
					disabled={!ready || spinning.length > 0}
					onclick={() => openPicker(reel.key)}
				>
					<span class="reel-label">{reel.label}{#if isKept}<span> · gardé</span>{/if}</span>
					<span class="value" class:unknown={face === "?"}>
						{#if face === "?"}
							<span aria-hidden="true">?</span><span class="visually-hidden">Surprise</span>
						{:else}{face}{/if}
					</span>
				</button>
			{/each}
		</div>

		{#if error}
			<p id="seance-erreur" tabindex="-1" role="alert">Rien ne va avec ces choix. Remets une case sur « Surprise ».</p>
		{/if}

		<button class="button big" type="button" disabled={!ready || spinning.length > 0} onclick={pull}>
			{spinning.length > 0 ? "Ça tourne…" : "Tirer ma séance"}
		</button>
	{/if}

	{#if session && brief && stage !== "machine"}
		<section id="seance" aria-labelledby="seance-titre">
			<h2 id="seance-titre" class="visually-hidden" tabindex="-1">Ta séance</h2>

			{#if stage === "session"}
				<ul class="locks" aria-label="Touche ce que tu veux garder avant de relancer">
					{#each reels as reel, index (reel.key)}
						{@const isKept = kept[reel.key] !== ""}
						<li>
							<button class="lock" class:kept={isKept} type="button" data-reel={reel.key} onclick={() => toggleKeep(reel.key)}>
								<span aria-hidden="true">{isKept ? "🔒" : "🔓"}</span>
								{faceOf(reel, index)}<span class="visually-hidden">, {isKept ? "gardé" : "garder"}</span>
							</button>
						</li>
					{/each}
				</ul>
				<p class="detail">{brief.detail}</p>
			{/if}

			{#if stage !== "done"}
				<ol class="cards">
					{#each brief.steps as step, index (step.label)}
						<li style={`--order: ${index}`}>
							<details name="exercice">
								<summary>
									<span class="volume">{step.volume.replace("répétitions", "reps")}</span>
									<span class="name">{step.nom}</span>
								</summary>
								{#if step.consigne}<p>{step.consigne}</p>{/if}
							</details>
						</li>
					{/each}
				</ol>
			{/if}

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

			<div class="controls">
				{#key `${session.seed}-${round}`}
					<WodTimer
						{session}
						onstart={() => {
							finishedRounds = null;
							playing = true;
						}}
						onfinish={(rounds) => (finishedRounds = rounds)}
					/>
				{/key}
				<div class="pair">
					{#if stage === "session"}
						<button class="button-ghost" type="button" onclick={pull}>Relancer</button>
						<button class="button-ghost" type="button" onclick={restart}>Régler</button>
						<button class="button-ghost" type="button" onclick={challenge}>Défie un ami</button>
					{:else if stage === "play"}
						<button class="button-ghost" type="button" onclick={stop}>Arrêter</button>
					{:else}
						<button class="button-ghost" type="button" onclick={challenge}>Défie un ami</button>
						<button class="button-ghost" type="button" onclick={restart}>Nouvelle séance</button>
					{/if}
				</div>
				{#if stage === "session"}<p class="hint">Avant : {session.warmupMin} min d'échauffement, en plus.</p>{/if}
				{#if shareMessage}<p role="status">{shareMessage}</p>{/if}
			</div>
		</section>
	{/if}

	<dialog bind:this={picker} aria-labelledby="choix-titre" onclose={() => (open = null)}>
		{#if openReel}
			<h2 id="choix-titre">{openReel.label}</h2>
			<div class="choices">
				{#each [{ value: "", label: "Surprise", hint: "La machine choisit" }, ...openReel.options] as option (option.value)}
					<button class="chip" type="button" aria-pressed={kept[openReel.key] === option.value} onclick={() => choose(option.value)}>
						<span>{option.label}{#if option.hint}<small>{option.hint}</small>{/if}</span>
					</button>
				{/each}
			</div>
		{/if}
	</dialog>
</div>

<style>
	.game,
	section,
	.controls {
		display: grid;
		gap: var(--space-2);
	}

	.game[data-stage="machine"] {
		gap: var(--space-3);
		grid-template-rows: auto auto minmax(0, 1fr) auto;
	}

	section {
		grid-template-rows: auto;
		align-content: start;
	}

	h1,
	h2,
	p {
		margin: 0;
	}

	h1 {
		font-size: clamp(2rem, 8vw, 3.25rem);
		text-align: center;
	}

	h1 span {
		color: var(--color-title-b);
	}

	h2 {
		font-size: 1.75rem;
	}

	button {
		cursor: pointer;
	}

	/* Niveau : un tap */
	.levels {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: var(--space-2);
		min-inline-size: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	.level {
		position: relative;
		display: grid;
		justify-items: center;
		align-content: center;
		min-height: 3.75rem;
		border: 2px solid var(--color-line);
		border-radius: var(--radius);
		font-size: 0.875rem;
		font-weight: 700;
		cursor: pointer;
	}

	.level input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}

	.level:has(:checked) {
		border-color: var(--color-time-bg);
		background: var(--color-time-bg);
		color: var(--color-time-text);
	}

	.level:has(:focus-visible) {
		outline: 3px solid var(--color-text);
		outline-offset: 3px;
	}

	/* Les quatre cases */
	.reels {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		grid-auto-rows: minmax(6rem, 1fr);
		gap: var(--space-2);
		max-height: 30rem;
	}

	.reel {
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		gap: var(--space-1);
		overflow: hidden;
		padding: var(--space-3);
		border: 2px solid var(--color-title-a);
		border-radius: var(--radius);
		background: var(--color-surface);
		color: var(--color-text);
		font: inherit;
		text-align: left;
	}

	.reel-label {
		font-size: 0.875rem;
		font-weight: 600;
	}

	.value {
		font-family: var(--font-title);
		font-size: clamp(1.25rem, 5.5vw, 2rem);
		font-weight: 800;
		line-height: 1.05;
		letter-spacing: -0.03em;
	}

	.value.unknown {
		color: var(--color-title-b);
		font-size: 3.25rem;
		line-height: 0.9;
	}

	.kept {
		border-color: var(--color-time-bg) !important;
		background: var(--color-time-bg) !important;
		color: var(--color-time-text) !important;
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

	.big {
		width: 100%;
		min-height: 3.75rem;
		font-size: 1.125rem;
	}

	/* La séance */
	.locks {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.lock {
		width: 100%;
		height: 100%;
		min-height: var(--tap-min);
		padding: var(--space-1) var(--space-2);
		border: 2px solid var(--color-title-a);
		border-radius: var(--radius-button);
		background: var(--color-surface);
		color: var(--color-text);
		font: inherit;
		font-size: 0.875rem;
		font-weight: 700;
		line-height: 1.2;
		text-align: left;
	}

	.detail,
	.hint {
		color: var(--color-text-muted);
		font-size: 0.9375rem;
		line-height: 1.35;
	}

	.hint {
		font-size: 0.875rem;
		text-align: center;
	}

	.cards {
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.cards li {
		overflow: hidden;
		border-radius: var(--radius-button);
		background: var(--color-time-bg);
		color: var(--color-time-text);
		animation: deal 380ms cubic-bezier(0.2, 0.8, 0.3, 1.2) backwards;
		animation-delay: calc(var(--order) * 90ms);
	}

	.cards li:nth-child(even) {
		background: var(--color-band-bg);
		color: var(--color-band-text);
	}

	@keyframes deal {
		from {
			transform: translateX(-2rem) rotate(-2deg);
		}
	}

	summary {
		display: grid;
		grid-template-columns: 5.5rem 1fr auto;
		gap: var(--space-2);
		align-items: center;
		min-height: 3rem;
		padding: var(--space-1) var(--space-3);
		line-height: 1.15;
		list-style: none;
		cursor: pointer;
	}

	summary::-webkit-details-marker {
		display: none;
	}

	summary::after {
		content: "?" / "Comment faire";
		display: grid;
		place-items: center;
		width: 1.5rem;
		aspect-ratio: 1;
		border: 2px solid currentColor;
		border-radius: 50%;
		font-size: 0.875rem;
		font-weight: 700;
	}

	summary:focus-visible {
		outline-color: currentColor;
		outline-offset: -5px;
	}

	.volume {
		font-family: var(--font-title);
		font-size: 1.375rem;
		font-weight: 800;
		letter-spacing: -0.03em;
	}

	.name {
		font-weight: 700;
	}

	details p {
		padding: 0 var(--space-3) var(--space-2);
	}

	.pair {
		display: flex;
		gap: var(--space-2);
	}

	.pair .button-ghost {
		flex: 1 1 auto;
		padding-inline: var(--space-2);
	}

	/* En jeu : le chrono d'abord, les exercices en rappel dessous. */
	[data-stage="play"] .controls {
		order: -1;
	}

	[data-stage="play"] summary {
		min-height: var(--tap-min);
	}

	[data-stage="play"] .volume {
		font-size: 1.125rem;
	}

	[data-stage="done"] .controls :global(.clock) {
		display: none;
	}

	.bravo {
		position: relative;
		display: grid;
		align-content: center;
		gap: var(--space-2);
		min-height: 18rem;
		padding: var(--space-4) var(--space-3);
		overflow: hidden;
		border-radius: var(--radius);
		background: var(--color-band-bg);
		color: var(--color-band-text);
		font-size: 1.125rem;
		text-align: center;
	}

	.bravo-title {
		font-family: var(--font-title);
		font-size: clamp(2rem, 9vw, 3.25rem);
		font-weight: 800;
		line-height: 1.05;
		letter-spacing: -0.04em;
	}

	.confetti i {
		position: absolute;
		top: -1rem;
		left: calc(mod(var(--i) * 41, 100) * 1%);
		width: 0.5rem;
		height: 0.875rem;
		background: var(--color-time-bg);
		animation: fall 1.8s ease-in calc(var(--i) * 45ms) 2 both;
	}

	.confetti i:nth-child(even) {
		background: var(--color-duo-bg);
	}

	@keyframes fall {
		to {
			transform: translateY(22rem) rotate(540deg);
		}
	}

	/* Choix précis : un panneau par-dessus, la machine ne bouge pas. */
	dialog {
		width: min(100% - 2rem, 32rem);
		max-height: 80dvh;
		padding: var(--space-4) var(--space-3);
		border: 2px solid var(--color-title-a);
		border-radius: var(--radius);
		background: var(--color-bg);
		color: var(--color-text);
	}

	dialog::backdrop {
		background: color-mix(in srgb, var(--color-ink) 75%, transparent);
	}

	.choices {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-top: var(--space-3);
	}

	.chip {
		min-height: var(--tap-min);
		padding: var(--space-2) var(--space-3);
		border: 2px solid var(--color-line);
		border-radius: var(--radius-button);
		background: var(--color-surface);
		color: var(--color-text);
		font: inherit;
		font-weight: 700;
		line-height: 1.2;
		text-align: left;
	}

	.chip small {
		display: block;
		font-weight: 400;
	}

	.chip[aria-pressed="true"] {
		border-color: var(--color-duo-bg);
		background: var(--color-duo-bg);
		color: var(--color-duo-text);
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
