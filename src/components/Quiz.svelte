<script lang="ts">
// Îlot du quiz (US2.2, US2.3). Les textes, le profil et le résultat vivent dans src/lib/quiz.ts.
// Avec JavaScript : une question à la fois, puis le résultat. Sans : les 7 questions dans l'adresse.
import { onMount } from "svelte";
import { todayInParis } from "../lib/dates";
import {
	emptyQuizAnswers,
	explainQuiz,
	parseQuizSearch,
	profileFromAnswers,
	QUIZ_QUESTIONS,
	type QuizAnswerMap,
	type QuizFacts,
	rankRaces,
	serializeQuizSearch,
} from "../lib/quiz";
import type { QuizConfig, RaceEvent } from "../lib/schemas";
import QuizResult from "./QuizResult.svelte";

interface Props {
	/** Adresse du formulaire, pour le fonctionnement sans JavaScript. */
	action: string;
	base: string;
	races: QuizFacts[];
	events: RaceEvent[];
	config: QuizConfig;
	/** Date du build, remplacée par la date du jour dans le navigateur. */
	buildDate: string;
}
const { action, base, races, events, config, buildDate }: Props = $props();

const total = QUIZ_QUESTIONS.length;
let answers = $state<QuizAnswerMap>(emptyQuizAnswers());
let step = $state(1);
let ready = $state(false);
let showResult = $state(false);
let today = $state(buildDate);

const profile = $derived(profileFromAnswers(answers));
const result = $derived(
	profile
		? explainQuiz(
				profile,
				rankRaces(profile, races, events, config, today),
				races,
				config,
			)
		: null,
);
const question = $derived(QUIZ_QUESTIONS[step - 1] ?? QUIZ_QUESTIONS[0]);
const editHref = $derived(
	`${action}?${serializeQuizSearch(answers, 1).toString()}`,
);

onMount(() => {
	const parsed = parseQuizSearch(new URLSearchParams(window.location.search));
	answers = parsed.answers;
	step = parsed.etape ?? 1;
	today = todayInParis();
	showResult =
		profileFromAnswers(parsed.answers) !== null && parsed.etape === null;
	ready = true;
});

$effect(() => {
	if (!ready) return;
	const query = serializeQuizSearch(
		answers,
		showResult ? null : step,
	).toString();
	const url = `${window.location.pathname}${query ? `?${query}` : ""}`;
	const current = `${window.location.pathname}${window.location.search}`;
	if (url !== current) window.history.replaceState(null, "", url);
});

function focusQuestion() {
	queueMicrotask(() => document.getElementById("quiz-question")?.focus());
}

function focusResult() {
	queueMicrotask(() => document.getElementById("recommandation")?.focus());
}

/** Un clic répond et passe à la suite : pas de bouton à valider. */
function choose(id: (typeof QUIZ_QUESTIONS)[number]["id"], value: string) {
	answers[id] = value;
	if (step < total) {
		step += 1;
		focusQuestion();
	} else if (profileFromAnswers(answers)) {
		showResult = true;
		document.documentElement.dataset.quizResultat = "1";
		focusResult();
	}
}

function editAnswers() {
	delete document.documentElement.dataset.quizResultat;
	showResult = false;
	step = 1;
	focusQuestion();
}
</script>

{#if showResult && result}
	<QuizResult {result} {events} {today} {base} {editHref} onedit={editAnswers} />
{:else if showResult}
	<p class="empty">Aucune course notée ne correspond à ce format.</p>
	<p><a class="text-link" href={editHref} onclick={(event) => { event.preventDefault(); editAnswers(); }}>Modifier mes réponses</a></p>
{:else if ready}
	<div class="quiz" role="group" aria-labelledby="quiz-question">
		<div class="progress">
			<p id="quiz-progress">Question {step} sur {total}</p>
			<progress value={step} max={total} aria-labelledby="quiz-progress"></progress>
		</div>
		{#key question.id}
			<h2 id="quiz-question" tabindex="-1">{question.prompt}</h2>
			<div class="answers">
				{#each question.options as option (option.value)}
					<button
						class="answer"
						type="button"
						aria-pressed={answers[question.id] === option.value}
						onclick={(event) => {
							// Un double-clic ne doit pas répondre aussi à la question suivante.
							if (event.detail < 2) choose(question.id, option.value);
						}}
					>
						{option.label}
					</button>
				{/each}
			</div>
		{/key}
		<button
			class="back"
			type="button"
			disabled={step === 1}
			onclick={() => {
				step -= 1;
				focusQuestion();
			}}
		>
			Retour
		</button>
	</div>
{:else}
	<!-- Sans JavaScript : les 7 questions d'un coup, envoyées dans l'adresse. -->
	<form method="get" {action} autocomplete="off">
		{#each QUIZ_QUESTIONS as item (item.id)}
			<fieldset>
				<legend>{item.prompt}</legend>
				{#each item.options as option (option.value)}
					<label><input type="radio" name={item.id} value={option.value} required /> {option.label}</label>
				{/each}
			</fieldset>
		{/each}
		<button class="button" type="submit">Voir ma course</button>
	</form>
{/if}

<style>
	/* Avec JavaScript, le formulaire de secours n'apparaît jamais. */
	:global(html[data-js]) form {
		display: none;
	}

	.quiz {
		display: grid;
		grid-template-rows: auto auto 1fr auto;
		gap: var(--space-3);
		align-content: start;
	}

	.progress {
		display: grid;
		gap: var(--space-2);
	}

	#quiz-progress {
		margin: 0;
		color: var(--color-text-muted);
		font-weight: 600;
	}

	progress {
		width: 100%;
		height: 0.5rem;
		border: 0;
		border-radius: 999px;
		background: var(--color-surface);
	}

	progress::-webkit-progress-bar {
		background: var(--color-surface);
		border-radius: 999px;
	}

	progress::-webkit-progress-value {
		background: var(--color-title-b);
		border-radius: 999px;
		transition: inline-size 250ms ease-out;
	}

	progress::-moz-progress-bar {
		background: var(--color-title-b);
		border-radius: 999px;
	}

	h2 {
		margin: 0;
		font-size: clamp(2rem, 8vw, 3.25rem);
		font-weight: 800;
		line-height: 1.05;
		letter-spacing: -0.045em;
		outline: none;
	}

	.answers {
		display: grid;
		gap: var(--space-2);
		align-content: start;
	}

	.answer {
		min-height: 3.5rem;
		padding: var(--space-2) var(--space-3);
		border: 2px solid var(--color-line);
		border-radius: var(--radius);
		background: var(--color-surface);
		color: var(--color-text);
		font-family: var(--font-title);
		font-size: 1.125rem;
		font-weight: 700;
		line-height: 1.2;
		letter-spacing: -0.02em;
		text-align: left;
		cursor: pointer;
		animation: arrive 260ms ease-out backwards;
	}

	.answer:nth-child(2) {
		animation-delay: 40ms;
	}

	.answer:nth-child(3) {
		animation-delay: 80ms;
	}

	.answer:nth-child(n + 4) {
		animation-delay: 120ms;
	}

	@keyframes arrive {
		from {
			transform: translateX(1.5rem);
		}
	}

	@media (hover: hover) {
		.answer:hover {
			border-color: var(--color-duo-bg);
			background: var(--color-duo-bg);
			color: var(--color-duo-text);
		}
	}

	.answer:active,
	.answer[aria-pressed="true"] {
		border-color: var(--color-time-bg);
		background: var(--color-time-bg);
		color: var(--color-time-text);
	}

	.answer[aria-pressed="true"]::after {
		content: " ✓" / "";
	}

	.back {
		justify-self: start;
		min-height: var(--tap-min);
		min-width: var(--tap-min);
		padding: 0;
		border: 0;
		background: none;
		color: var(--color-text-muted);
		font: inherit;
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 0.25em;
		cursor: pointer;
	}

	.back:disabled {
		visibility: hidden;
	}

	form {
		display: grid;
		gap: var(--space-4);
	}

	fieldset {
		display: grid;
		gap: var(--space-1);
		border: 1px solid var(--color-line);
		border-radius: var(--radius);
	}

	legend {
		font-weight: 700;
	}

	label {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-min);
	}

	.empty {
		font-size: 1.25rem;
	}

	.text-link {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap-min);
		color: var(--color-text-muted);
	}

	@media (min-width: 40rem) {
		.answers {
			grid-template-columns: 1fr 1fr;
		}

		.answer {
			min-height: 6rem;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.answer {
			animation: none;
		}
	}
</style>
