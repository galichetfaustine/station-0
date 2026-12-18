// robots.txt (US4.1) : tout est ouvert, le plan du site est sur l'adresse principale.
import { robotsTxt } from "../lib/seo";

export function GET(): Response {
	return new Response(robotsTxt(), {
		headers: { "Content-Type": "text/plain; charset=utf-8" },
	});
}
