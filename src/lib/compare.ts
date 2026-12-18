// Duel de deux courses (US1.9). L'adresse porte les deux courses : le lien se partage.
import { CATEGORIES, CATEGORY_LABELS } from "./bareme.ts";
import {
	type CatalogueRace,
	toCatalogueRace as toCatalogue,
} from "./catalogue.ts";
import { formatDistance } from "./race-page.ts";
import type { BaremeConfig, Race, RaceEvent } from "./schemas.ts";

export interface CompareRace extends CatalogueRace {
	/** Distance courue par athlète, « Sans course à pied », ou « Non publiée ». */
	distance: string;
	/** Nombre d'épreuves hors course à pied ; null si le déroulé n'est pas publié. */
	stations: number | null;
}

export interface DuelRow {
	label: string;
	a: number | null;
	b: number | null;
}

export interface DuelSelection {
	a: string;
	b: string;
}

export function toCompareRace(
	race: Race,
	config: BaremeConfig,
	events: RaceEvent[],
	today: string,
): CompareRace {
	const run = race.bareme.course;
	return {
		...toCatalogue(race, config, events, today),
		distance:
			run === null
				? "Non publiée"
				: run.distanceM === 0
					? "Sans course à pied"
					: formatDistance(run.distanceM),
		stations:
			// Les obstacles de Spartan sont décrits en une seule ligne : le compte n'aurait pas de sens.
			race.deroule.length === 0 || race.typeCourse === "obstacles"
				? null
				: race.deroule.filter((segment) => segment.type !== "course").length,
	};
}

/** Lit les deux courses ; une course inconnue ou en double est remplacée par celle par défaut. */
export function parseDuel(
	params: URLSearchParams,
	slugs: readonly string[],
	fallback: DuelSelection,
): DuelSelection {
	const read = (key: "a" | "b") => {
		const value = params.get(key);
		return value !== null && slugs.includes(value) ? value : null;
	};
	const a = read("a") ?? (read("b") === fallback.a ? fallback.b : fallback.a);
	const wanted = read("b");
	const b =
		wanted !== null && wanted !== a
			? wanted
			: a === fallback.b
				? fallback.a
				: fallback.b;
	return { a, b };
}

/** Change une course ; si elle est déjà en face, les deux s'échangent. */
export function pickRace(
	duel: DuelSelection,
	side: "a" | "b",
	slug: string,
): DuelSelection {
	const other = side === "a" ? "b" : "a";
	if (duel[other] === slug) return { a: duel.b, b: duel.a };
	return { ...duel, [side]: slug };
}

export function duelRows(a: CompareRace, b: CompareRace): DuelRow[] {
	return [
		{ label: "Globale", a: a.noteGlobale, b: b.noteGlobale },
		...CATEGORIES.map((category) => ({
			label: CATEGORY_LABELS[category],
			a: a.notes[category].note,
			b: b.notes[category].note,
		})),
	];
}

/** Une phrase tirée de la note globale, sans dire qu'une course est « meilleure ». */
export function verdict(a: CompareRace, b: CompareRace): string {
	if (a.noteGlobale === null || b.noteGlobale === null)
		return "Pas de verdict : une des deux courses n'a pas encore de note globale.";
	if (a.noteGlobale === b.noteGlobale)
		return "Égalité : même difficulté globale. Regarde les détails pour choisir.";
	const easier = a.noteGlobale < b.noteGlobale ? a : b;
	return `${easier.nom} est la plus accessible des deux.`;
}
