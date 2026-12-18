// @ts-check
import svelte from "@astrojs/svelte";
import { defineConfig, fontProviders } from "astro/config";

// GitHub Pages sert le site dans /station-0 : deploy.yml donne SITE_URL et SITE_BASE au build.
// Sans ces variables, le site est à la racine : sur Vercel s'il y est encore relié, sinon en local et dans les tests.
const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const siteUrl =
	process.env.SITE_URL ||
	(vercelHost ? `https://${vercelHost}` : "http://localhost:4321");
const siteBase = process.env.SITE_BASE || "/";

export default defineConfig({
	site: siteUrl,
	base: siteBase,
	output: "static",
	integrations: [svelte()],
	// Polices (D8) téléchargées au build et servies par le site : aucun appel externe côté visiteur.
	fonts: [
		{
			provider: fontProviders.fontsource(),
			name: "Plus Jakarta Sans",
			cssVariable: "--font-plus-jakarta-sans",
			weights: ["700", "800"],
			styles: ["normal"],
			subsets: ["latin"],
			fallbacks: ["sans-serif"],
		},
		{
			provider: fontProviders.fontsource(),
			name: "Inter",
			cssVariable: "--font-inter",
			weights: ["400", "600", "700"],
			styles: ["normal"],
			subsets: ["latin"],
			fallbacks: ["sans-serif"],
		},
	],
});
