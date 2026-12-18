import { describe, expect, it } from "vitest";
import {
	type CompareRace,
	duelRows,
	parseDuel,
	pickRace,
	toCompareRace,
	verdict,
} from "./compare.ts";
import { baremeConfig, races } from "./races-data.ts";

const fallback = { a: "hyrox-open", b: "deka-fit" };
const slugs = races.map((race) => race.slug);
const parse = (query: string) =>
	parseDuel(new URLSearchParams(query), slugs, fallback);
const get = (slug: string): CompareRace => {
	const race = races.find((item) => item.slug === slug);
	if (!race) throw new Error(slug);
	return toCompareRace(race, baremeConfig, [], "2026-12-18");
};

describe("parseDuel", () => {
	it("lit les deux courses, et garde toujours deux courses différentes", () => {
		expect(parse("a=athx&b=deka-mile")).toEqual({ a: "athx", b: "deka-mile" });
		expect(parse("")).toEqual(fallback);
		expect(parse("a=inconnue")).toEqual(fallback);
		for (const query of [
			"a=deka-fit",
			"b=hyrox-open",
			"a=athx&b=athx",
			"a=deka-fit&b=deka-fit",
		]) {
			const duel = parse(query);
			expect(duel.a, query).not.toBe(duel.b);
		}
		expect(parse("a=deka-fit").a).toBe("deka-fit");
		expect(parse("b=hyrox-open").b).toBe("hyrox-open");
	});
});

describe("pickRace", () => {
	it("change un côté, ou échange si la course est déjà en face", () => {
		expect(pickRace(fallback, "b", "athx")).toEqual({
			a: "hyrox-open",
			b: "athx",
		});
		expect(pickRace(fallback, "a", "deka-fit")).toEqual({
			a: "deka-fit",
			b: "hyrox-open",
		});
	});
});

describe("comparaison", () => {
	it("donne la distance et le nombre d'épreuves", () => {
		expect(get("hyrox-open")).toMatchObject({ distance: "8 km", stations: 8 });
		expect(get("deka-strong").distance).toBe("Sans course à pied");
		expect(get("turf-games")).toMatchObject({
			distance: "Non publiée",
			stations: null,
		});
		expect(get("spartan-sprint").stations).toBeNull();
	});

	it("aligne la note globale et les 4 catégories", () => {
		const rows = duelRows(get("hyrox-open"), get("deka-strong"));
		expect(rows).toHaveLength(5);
		expect(rows[0]).toEqual({ label: "Globale", a: 4, b: 2 });
	});

	it("conclut d'après la note globale", () => {
		expect(verdict(get("hyrox-open"), get("deka-strong"))).toBe(
			"DEKA STRONG est la plus accessible des deux.",
		);
		expect(verdict(get("hyrox-open"), get("athx"))).toContain("Égalité");
		expect(verdict(get("hyrox-open"), get("turf-games"))).toContain(
			"Pas de verdict",
		);
	});
});
