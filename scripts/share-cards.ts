// Génère l'image de partage de chaque course (US4.1) : public/og/<slug>.png, 1200 × 630 px.
// Usage : npm run share-cards (à relancer quand un nom, un organisateur, un format ou une note change ;
// le test « images de partage » de src/lib/seo.test.ts le signale).
// Les cartes sont dessinées par src/pages/partage/[slug].astro, avec les polices du site,
// puis photographiées par Playwright. Aucun appel réseau hors de la machine.
import { spawn } from "node:child_process";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const port = 4398;
const origin = `http://localhost:${port}`;
const slugs = readdirSync("data/races")
	.filter((name) => name.endsWith(".json"))
	.map((name) => name.replace(/\.json$/, ""))
	.sort();

const server = spawn(
	"npx",
	["astro", "dev", "--port", String(port), "--ignore-lock"],
	{
		env: { ...process.env, STATION0_SHARE_CARDS: "1" },
		stdio: "ignore",
	},
);

async function waitForServer(): Promise<void> {
	for (let attempt = 0; attempt < 120; attempt++) {
		try {
			const response = await fetch(`${origin}/`);
			if (response.ok) return;
		} catch {
			// Le serveur démarre encore.
		}
		await new Promise((resolve) => setTimeout(resolve, 500));
	}
	throw new Error("Le serveur Astro n'a pas démarré en 60 s.");
}

const manifest: Record<string, unknown> = {};
try {
	await waitForServer();
	const browser = await chromium.launch();
	const page = await browser.newPage({
		viewport: { width: 1200, height: 630 },
	});
	mkdirSync("public/og", { recursive: true });
	for (const slug of slugs) {
		await page.goto(`${origin}/partage/${slug}/`);
		// La barre d'outils du serveur de développement ne doit pas apparaître sur l'image.
		await page.addStyleTag({
			content: "astro-dev-toolbar { display: none !important; }",
		});
		await page.evaluate(() => document.fonts.ready);
		const card = page.locator(".card");
		manifest[slug] = JSON.parse((await card.getAttribute("data-card")) ?? "");
		await card.screenshot({ path: `public/og/${slug}.png` });
		console.log(`✓ public/og/${slug}.png`);
	}
	await browser.close();
} finally {
	server.kill();
}

writeFileSync(
	"scripts/share-cards.json",
	`${JSON.stringify(manifest, null, "\t")}\n`,
);
console.log(`✓ ${slugs.length} image(s) de partage.`);
