// Référencement (US4.1) : adresses absolues, plan du site, robots.txt, image de partage et
// balises schema.org Event. Toutes les adresses partent de SITE.url, l'adresse principale,
// même quand la page est servie par la copie de secours (GitHub Pages, dans /station-0).
import { computeNotes, formatNote } from "./bareme.ts";
import { FORMAT_LABELS } from "./race-page.ts";
import type { BaremeConfig, Race, RaceEvent } from "./schemas.ts";
import { SITE } from "./site.ts";

/** Taille des images de partage par course (format attendu par les réseaux sociaux). */
export const SHARE_CARD_SIZE = { width: 1200, height: 630 } as const;

/** Image de partage des pages sans image dédiée : la photo d'accueil. */
export const DEFAULT_SHARE_IMAGE = {
	path: "/images/hero-course.jpg",
	width: 1264,
	height: 848,
	alt: "Traîneau chargé de disques corail et cobalt et deux kettlebells sur le gazon d'une salle",
} as const;

/** Chemin de la page, sans la base du site (« /station-0 » sur GitHub Pages). */
export function stripBase(pathname: string, base: string): string {
	const prefix = base.endsWith("/") ? base.slice(0, -1) : base;
	if (prefix && (pathname === prefix || pathname.startsWith(`${prefix}/`))) {
		return pathname.slice(prefix.length) || "/";
	}
	return pathname;
}

/** Adresse absolue sur l'adresse principale, à partir d'un chemin depuis la racine du site. */
export function absoluteUrl(path: string, siteUrl: string = SITE.url): string {
	const root = siteUrl.endsWith("/") ? siteUrl.slice(0, -1) : siteUrl;
	return `${root}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Adresse canonique d'une page, quel que soit l'hébergeur qui la sert. */
export function canonicalUrl(pathname: string, base: string): string {
	return absoluteUrl(stripBase(pathname, base));
}

/** Toutes les pages du site, dans l'ordre du plan du site. */
export function sitePaths(races: Pick<Race, "slug">[]): string[] {
	return [
		"/",
		"/courses/",
		...races.map((race) => `/courses/${race.slug}/`),
		"/comparer/",
		"/quiz/",
		"/wod/",
		"/methode/",
	];
}

/** Plan du site (sitemap.xml), au format du protocole sitemaps.org. */
export function sitemapXml(paths: string[]): string {
	const urls = paths
		.map((path) => `\t<url><loc>${escapeXml(absoluteUrl(path))}</loc></url>`)
		.join("\n");
	return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

/** robots.txt : tout est ouvert, et le plan du site est indiqué sur l'adresse principale. */
export function robotsTxt(): string {
	return `User-agent: *\nAllow: /\n\nSitemap: ${absoluteUrl("/sitemap.xml")}\n`;
}

function escapeXml(text: string): string {
	return text
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&apos;");
}

/** Image de partage d'une course, générée par scripts/share-cards.ts. */
export function shareImagePath(slug: string): string {
	return `/og/${slug}.png`;
}

/** Ce qu'affiche l'image de partage d'une course : sert à la dessiner et à vérifier qu'elle est à jour. */
export interface ShareCardContent {
	nom: string;
	organisateur: string;
	/** Note globale écrite (« 3,5 »), ou null si le règlement n'est pas public. */
	note: string | null;
	formats: string[];
}

export function shareCardContent(
	race: Race,
	config: BaremeConfig,
): ShareCardContent {
	const { globale } = computeNotes(race.bareme, race.dureeMoyenneMin, config);
	return {
		nom: race.nom,
		organisateur: race.organisateur,
		note: globale.note === null ? null : formatNote(globale.note),
		formats: race.formats.map((format) => FORMAT_LABELS[format]),
	};
}

/** Texte alternatif de l'image de partage d'une course. */
export function shareCardAlt(content: ShareCardContent): string {
	const note =
		content.note === null
			? "note à venir"
			: `difficulté globale ${content.note} sur 5`;
	return `${content.nom}, ${note}, sur Station 0`;
}

/** Description de la fiche d'une course : la note d'abord, puis à qui elle s'adresse. */
export function raceDescription(
	race: Pick<Race, "nom" | "pourQui">,
	note: string | null,
): string {
	const lead =
		note === null
			? `${race.nom} : note à venir.`
			: `${race.nom} : difficulté ${note}/5.`;
	return `${lead} ${race.pourQui}`;
}

/** Une balise schema.org Event par date à venir (fiche d'une course). */
export function raceEventsJsonLd(
	race: Pick<
		Race,
		"slug" | "nom" | "organisateur" | "siteOfficiel" | "pourQui"
	>,
	events: Pick<
		RaceEvent,
		"date" | "dateFin" | "ville" | "pays" | "lienInscription"
	>[],
): Record<string, unknown>[] {
	return events.map((event) => ({
		"@context": "https://schema.org",
		"@type": "Event",
		name: `${race.nom} ${event.ville}`,
		description: race.pourQui,
		startDate: event.date,
		endDate: event.dateFin ?? event.date,
		eventStatus: "https://schema.org/EventScheduled",
		eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
		location: {
			"@type": "Place",
			name: event.ville,
			address: {
				"@type": "PostalAddress",
				addressLocality: event.ville,
				addressCountry: event.pays,
			},
		},
		organizer: {
			"@type": "Organization",
			name: race.organisateur,
			url: race.siteOfficiel,
		},
		url: event.lienInscription,
		image: absoluteUrl(shareImagePath(race.slug)),
	}));
}

/** JSON à placer dans une balise <script type="application/ld+json"> sans pouvoir la refermer. */
export function jsonLdScript(data: unknown): string {
	return JSON.stringify(data).replaceAll("<", "\\u003c");
}
