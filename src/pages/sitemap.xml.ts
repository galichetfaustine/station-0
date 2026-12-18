// Plan du site (US4.1), sur l'adresse principale.
import { races } from "../lib/races-data";
import { sitemapXml, sitePaths } from "../lib/seo";

export function GET(): Response {
	return new Response(sitemapXml(sitePaths(races)), {
		headers: { "Content-Type": "application/xml; charset=utf-8" },
	});
}
