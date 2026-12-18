import { describe, expect, it } from "vitest";
import { NAV, SITE } from "./site";

describe("SITE", () => {
	it("porte le nom validé en D1", () => {
		expect(SITE.name).toBe("Station 0");
	});

	it("est en français", () => {
		expect(SITE.lang).toBe("fr");
	});
});

describe("NAV", () => {
	it("suit le parcours : Quiz, Courses, WOD", () => {
		expect(NAV.map((item) => item.label)).toEqual(["Quiz", "Courses", "WOD"]);
		expect(NAV.map((item) => item.path)).toEqual([
			"/quiz/",
			"/courses/",
			"/wod/",
		]);
	});
});
