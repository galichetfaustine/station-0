import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const shared =
	"wod/?graine=abcdef0123456789&course=hyrox-open&cap=20&format=forTime";

const reel = (page: Page, key: string) => page.locator(`[data-reel=${key}]`);
const relaunch = (page: Page) =>
	page.getByRole("button", { name: "Relancer", exact: true });

/** Ouvre une case de la machine et garde une valeur. */
async function keep(page: Page, label: string, value: string) {
	await page.locator(".reel", { hasText: label }).click();
	await page.locator(".chip", { hasText: value }).first().click();
	await expect(page.getByRole("dialog")).toBeHidden();
}

test("la machine tire une séance, et le même lien la redonne", async ({
	page,
}) => {
	await page.goto("wod/");
	const pull = page.getByRole("button", { name: "Tirer ma séance" });
	await expect(pull).toBeEnabled();
	await expect(page.locator("main .button")).toHaveCount(1);
	await expect(page.locator("#seance")).toHaveCount(0);
	expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

	await pull.focus();
	await page.keyboard.press("Enter");
	const heading = page.getByRole("heading", { name: "Ta séance" });
	await expect(heading).toBeFocused();
	await expect(page).toHaveURL(/graine=[a-z0-9]{16}/);

	const names = await page.locator("#seance .name").allTextContents();
	expect(names.length).toBeGreaterThanOrEqual(3);
	const link = page.url();

	await page.reload();
	await expect(relaunch(page)).toBeEnabled();
	await expect(page.locator("#seance .name")).toHaveText(names);
	expect(page.url()).toBe(link);
	await expect(page.locator("main .button")).toHaveCount(1);

	// Les cartes arrivent avec une petite animation : on la laisse finir.
	await page.waitForTimeout(1200);
	expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("une case gardée ne bouge plus, le reste change", async ({ page }) => {
	await page.goto("wod/");
	await page.getByText("Intermédiaire").click();
	await keep(page, "Course", "Mix");
	await keep(page, "Matériel", "Sans matériel");
	await keep(page, "Format", "AMRAP");
	await page.getByRole("button", { name: "Tirer ma séance" }).click();
	await expect(page.locator("#seance")).toContainText("Mix");
	await expect(page.locator("#seance")).toContainText("AMRAP");
	for (const part of [
		/course=mix/,
		/materiel=aucun/,
		/format=amrap/,
		/niveau=intermediaire/,
	]) {
		await expect(page).toHaveURL(part);
	}
	await expect(page).not.toHaveURL(/cap=/);

	// Garder la durée tirée, libérer le format.
	await reel(page, "cap").click();
	await expect(reel(page, "cap")).toContainText(", gardé");
	await reel(page, "format").click();
	const before = new URL(page.url()).searchParams.get("graine");
	await relaunch(page).click();
	await expect(page).toHaveURL(/cap=(15|20)/);
	await expect(page).not.toHaveURL(/format=/);
	await expect(page).toHaveURL(/course=mix/);
	expect(new URL(page.url()).searchParams.get("graine")).not.toBe(before);
});

test("?course=slug garde la course, un slug inconnu non", async ({ page }) => {
	await page.goto("wod/?course=hyrox-open");
	await expect(reel(page, "course")).toContainText("HYROX Open solo");
	await expect(reel(page, "course")).toContainText("gardé");
	await expect(page.locator("#seance")).toHaveCount(0);
	await page.getByRole("button", { name: "Tirer ma séance" }).click();
	await expect(page.locator("#seance")).toContainText("HYROX Open solo");
	await expect(page).toHaveURL(/course=hyrox-open/);
	await expect(page).not.toHaveURL(/niveau=/);

	await page.goto("wod/?course=inconnue");
	await expect(reel(page, "course")).toContainText("Surprise");
});

test("le lien partagé redonne les mêmes exercices et les mêmes réglages", async ({
	page,
}) => {
	await page.goto(shared);
	await expect(relaunch(page)).toBeEnabled();
	await expect(reel(page, "course")).toContainText("HYROX Open solo");
	await expect(reel(page, "cap")).toContainText("20 min");
	await expect(reel(page, "format")).toContainText("For Time");
	await expect(page.locator("#seance")).toContainText("5 min d'échauffement");
	const names = await page.locator("#seance .name").allTextContents();
	expect(names.length).toBeGreaterThanOrEqual(3);
	await page.reload();
	await expect(page.locator("#seance .name")).toHaveText(names);
});

test("« Défie un ami » copie le message et le lien", async ({ page }) => {
	await page.addInitScript(() => {
		Object.defineProperty(navigator, "share", { value: undefined });
		Object.defineProperty(navigator, "clipboard", {
			value: {
				writeText: async (text: string) => {
					document.documentElement.dataset.copied = text;
				},
			},
		});
	});
	await page.goto(shared);
	await page.getByRole("button", { name: "Défie un ami" }).click();
	await expect(page.getByText("Défi copié.")).toBeVisible();
	const copied = await page.locator("html").getAttribute("data-copied");
	expect(copied).toContain("For Time de 20 min");
	expect(copied).toContain("graine=abcdef0123456789");
});

test("la fin de séance est fêtée, avec les tours comptés", async ({ page }) => {
	await page.clock.install({ time: new Date("2026-11-20T10:00:00Z") });
	await page.goto(shared);
	await page.getByRole("button", { name: "Lancer", exact: true }).click();
	await page.getByRole("button", { name: "Compter un tour" }).click();
	await page.getByRole("button", { name: "Compter un tour" }).click();
	await expect(page.getByText("Bravo, c'est fait !")).toHaveCount(0);
	await page.clock.fastForward(21 * 60_000);
	await expect(page.getByText("Bravo, c'est fait !")).toBeVisible();
	await expect(page.locator(".bravo")).toContainText("2 tours au compteur");
	await page.getByRole("button", { name: "Recommencer" }).click();
	await expect(page.getByText("Bravo, c'est fait !")).toHaveCount(0);
});

test("sans animation, la séance arrive tout de suite", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("wod/");
	await page.getByRole("button", { name: "Tirer ma séance" }).click();
	await expect(page.locator("#seance")).toBeVisible({ timeout: 700 });
});

test("chaque étape du jeu tient dans l'écran d'un téléphone", async ({
	page,
}) => {
	await page.setViewportSize({ width: 390, height: 664 });
	await page.clock.install({ time: new Date("2026-11-20T10:00:00Z") });
	const check = async () => {
		const extra = await page.evaluate(
			() => document.documentElement.scrollHeight - window.innerHeight,
		);
		expect(extra).toBeLessThanOrEqual(0);
		for (const target of await page
			.locator("main button:visible, .level:visible, summary:visible")
			.all()) {
			const box = await target.boundingBox();
			expect(box?.height).toBeGreaterThanOrEqual(44);
			expect(box?.width).toBeGreaterThanOrEqual(44);
		}
	};
	await page.goto("wod/");
	await expect(
		page.getByRole("button", { name: "Tirer ma séance" }),
	).toBeEnabled();
	await check();
	await reel(page, "format").click();
	await check();

	await page.goto(shared);
	await expect(relaunch(page)).toBeEnabled();
	await check();
	await page.getByRole("button", { name: "Lancer", exact: true }).click();
	await expect(page.locator(".digits")).toBeVisible();
	await check();
	expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
	await page.clock.fastForward(21 * 60_000);
	await expect(page.locator(".bravo")).toBeVisible();
	await check();

	await page.getByRole("button", { name: "Nouvelle séance" }).click();
	await expect(
		page.getByRole("button", { name: "Tirer ma séance" }),
	).toBeVisible();
});

test("« Arrêter » ramène à la séance, minuteur à zéro", async ({ page }) => {
	await page.goto(shared);
	await page.getByRole("button", { name: "Lancer", exact: true }).click();
	await page.getByRole("button", { name: "Arrêter" }).click();
	await expect(relaunch(page)).toBeVisible();
	await expect(page.locator(".digits")).toBeHidden();
});
