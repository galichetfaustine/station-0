import { expect, test } from "@playwright/test";

const MAIN = "https://station-0.vercel.app";

test("chaque page a un titre, une description, une adresse canonique et une image de partage", async ({
	page,
}) => {
	for (const path of [
		"",
		"courses/",
		"courses/athx/",
		"quiz/",
		"wod/",
		"methode/",
	]) {
		await page.goto(`./${path}`);
		await expect(page).toHaveTitle(/Station 0/);
		const meta = (selector: string) =>
			page.locator(selector).getAttribute("content");
		expect((await meta('meta[name="description"]'))?.length).toBeGreaterThan(
			40,
		);
		await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
			"href",
			`${MAIN}/${path}`,
		);
		expect(await meta('meta[property="og:image"]')).toMatch(
			new RegExp(`^${MAIN}/`),
		);
	}
});

test("la fiche d'une course a son image de partage et ses dates en schema.org Event", async ({
	page,
	request,
}) => {
	await page.goto("./courses/hybrid-games/");
	await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
		"content",
		`${MAIN}/og/hybrid-games.png`,
	);
	expect((await request.get("og/hybrid-games.png")).status()).toBe(200);

	const json = await page
		.locator('script[type="application/ld+json"]')
		.textContent();
	const events = JSON.parse(json ?? "[]") as Record<string, unknown>[];
	expect(events.length).toBeGreaterThan(0);
	for (const event of events) {
		expect(event["@type"]).toBe("Event");
		expect(event.startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
	}
});

test("le plan du site ne liste que des pages qui existent", async ({
	request,
}) => {
	const robots = await (await request.get("robots.txt")).text();
	expect(robots).toContain(`Sitemap: ${MAIN}/sitemap.xml`);

	const xml = await (await request.get("sitemap.xml")).text();
	const urls = [...xml.matchAll(/<loc>(.+?)<\/loc>/g)].map((match) => match[1]);
	expect(urls.length).toBe(16);
	for (const url of urls) {
		const path = (url ?? "").replace(`${MAIN}/`, "");
		expect((await request.get(path)).status(), path).toBe(200);
	}
});

test("les pages qui dessinent les images de partage ne sont pas publiées", async ({
	request,
}) => {
	expect((await request.get("partage/athx/")).status()).toBe(404);
});
