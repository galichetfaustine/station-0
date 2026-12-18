import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import shareCardsManifest from "../../scripts/share-cards.json";
import { baremeConfig, races } from "./races-data";
import {
	absoluteUrl,
	canonicalUrl,
	jsonLdScript,
	raceDescription,
	raceEventsJsonLd,
	robotsTxt,
	shareCardAlt,
	shareCardContent,
	shareImagePath,
	sitemapXml,
	sitePaths,
	stripBase,
} from "./seo";
import { SITE } from "./site";

describe("adresse principale", () => {
	it("est station-0.vercel.app, sans barre finale", () => {
		expect(SITE.url).toBe("https://station-0.vercel.app");
	});

	it("sert de base à toutes les adresses absolues", () => {
		expect(absoluteUrl("/courses/")).toBe(
			"https://station-0.vercel.app/courses/",
		);
		expect(absoluteUrl("og/athx.png")).toBe(
			"https://station-0.vercel.app/og/athx.png",
		);
	});
});

describe("canonicalUrl", () => {
	it("donne la même adresse sur Vercel (racine) et sur GitHub Pages (/station-0)", () => {
		const vercel = canonicalUrl("/courses/athx/", "/");
		const pages = canonicalUrl("/station-0/courses/athx/", "/station-0");
		expect(vercel).toBe("https://station-0.vercel.app/courses/athx/");
		expect(pages).toBe(vercel);
	});

	it("gère l'accueil de la copie de secours, avec ou sans barre finale", () => {
		expect(canonicalUrl("/station-0/", "/station-0/")).toBe(
			"https://station-0.vercel.app/",
		);
		expect(stripBase("/station-0", "/station-0")).toBe("/");
	});

	it("ne retire pas un début de chemin qui ressemble seulement à la base", () => {
		expect(stripBase("/station-01/", "/station-0")).toBe("/station-01/");
	});
});

describe("plan du site", () => {
	const paths = sitePaths(races);

	it("liste l'accueil, le catalogue, les 11 fiches, le duel, le quiz, le WOD et la méthode", () => {
		expect(paths).toHaveLength(6 + races.length);
		expect(paths).toContain("/");
		for (const race of races) expect(paths).toContain(`/courses/${race.slug}/`);
		expect(new Set(paths).size).toBe(paths.length);
	});

	it("écrit des adresses absolues sur l'adresse principale", () => {
		const xml = sitemapXml(paths);
		expect(xml).toContain(
			'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
		);
		expect(xml).toContain(
			"<loc>https://station-0.vercel.app/courses/hyrox-open/</loc>",
		);
		expect(xml.match(/<url>/g)).toHaveLength(paths.length);
	});

	it("échappe les caractères réservés du XML", () => {
		expect(sitemapXml(["/a&b/"])).toContain(
			"<loc>https://station-0.vercel.app/a&amp;b/</loc>",
		);
	});

	it("est annoncé dans robots.txt", () => {
		expect(robotsTxt()).toContain(
			"Sitemap: https://station-0.vercel.app/sitemap.xml",
		);
		expect(robotsTxt()).toContain("Allow: /");
	});
});

describe("images de partage", () => {
	it("existe pour chaque course", () => {
		for (const race of races) {
			expect(
				existsSync(`public${shareImagePath(race.slug)}`),
				`image manquante pour ${race.slug} : lance npm run share-cards`,
			).toBe(true);
		}
	});

	it("est à jour : nom, organisateur, note et formats (sinon, lance npm run share-cards)", () => {
		const expected = Object.fromEntries(
			races.map((race) => [race.slug, shareCardContent(race, baremeConfig)]),
		);
		expect(shareCardsManifest).toEqual(expected);
	});

	it("a un texte alternatif qui donne la note", () => {
		expect(
			shareCardAlt({
				nom: "ATHX",
				organisateur: "ATHX",
				note: "3,5",
				formats: ["Solo"],
			}),
		).toBe("ATHX, difficulté globale 3,5 sur 5, sur Station 0");
		expect(
			shareCardAlt({
				nom: "X",
				organisateur: "Y",
				note: null,
				formats: [],
			}),
		).toBe("X, note à venir, sur Station 0");
	});
});

describe("raceDescription", () => {
	it("commence par la note, puis dit à qui s'adresse la course", () => {
		expect(
			raceDescription({ nom: "ATHX", pourQui: "Pour tout le monde." }, "3,5"),
		).toBe("ATHX : difficulté 3,5/5. Pour tout le monde.");
		expect(raceDescription({ nom: "X", pourQui: "Pour qui." }, null)).toBe(
			"X : note à venir. Pour qui.",
		);
	});
});

describe("raceEventsJsonLd", () => {
	const race = {
		slug: "hybrid-games",
		nom: "The Hybrid Games",
		organisateur: "The Hybrid Games",
		siteOfficiel: "https://thehybridgames.com/",
		pourQui: "Pour qui.",
	};

	it("décrit chaque date comme un Event schema.org, avec lieu, organisateur et lien d'inscription", () => {
		const [event] = raceEventsJsonLd(race, [
			{
				date: "2027-05-29",
				dateFin: "2027-05-31",
				ville: "Newcastle",
				pays: "GB",
				lienInscription: "https://thehybridgames.com/events/newcastle-2027/",
			},
		]);
		expect(event).toMatchObject({
			"@context": "https://schema.org",
			"@type": "Event",
			name: "The Hybrid Games Newcastle",
			startDate: "2027-05-29",
			endDate: "2027-05-31",
			eventStatus: "https://schema.org/EventScheduled",
			eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
			location: {
				"@type": "Place",
				name: "Newcastle",
				address: { addressLocality: "Newcastle", addressCountry: "GB" },
			},
			organizer: { name: "The Hybrid Games", url: race.siteOfficiel },
			url: "https://thehybridgames.com/events/newcastle-2027/",
			image: "https://station-0.vercel.app/og/hybrid-games.png",
		});
	});

	it("termine le jour même un événement d'un seul jour", () => {
		const [event] = raceEventsJsonLd(race, [
			{
				date: "2027-02-27",
				ville: "Liverpool",
				pays: "GB",
				lienInscription: "https://thehybridgames.com/events/liverpool/",
			},
		]);
		expect(event?.endDate).toBe("2027-02-27");
	});

	it("ne produit rien sans date à venir", () => {
		expect(raceEventsJsonLd(race, [])).toEqual([]);
	});
});

describe("jsonLdScript", () => {
	it("ne peut pas refermer la balise script", () => {
		const text = jsonLdScript({ name: "</script><script>alert(1)" });
		expect(text).not.toContain("</script>");
		expect(JSON.parse(text)).toEqual({ name: "</script><script>alert(1)" });
	});
});
