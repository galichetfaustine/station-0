import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { raceImagePath } from "./race-images.ts";

const list = (path: string, extension: string) =>
	readdirSync(new URL(`../../${path}`, import.meta.url))
		.filter((file) => file.endsWith(extension))
		.map((file) => file.slice(0, -extension.length));

describe("raceImagePath", () => {
	const slugs = list("data/races", ".json");
	const photos = list("public/images/courses", ".jpg");

	it("donne une photo exactement quand le fichier existe", () => {
		expect(slugs.filter((slug) => raceImagePath(slug) !== null)).toEqual(
			slugs.filter((slug) => photos.includes(slug)),
		);
		expect(photos.filter((photo) => !slugs.includes(photo))).toEqual([]);
	});

	it("ne donne rien pour une course inconnue", () => {
		expect(raceImagePath("inconnue")).toBeNull();
	});
});
