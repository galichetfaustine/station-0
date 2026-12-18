import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const forTime =
	"wod/?graine=abcdef0123456789&course=hyrox-open&cap=20&format=forTime";
const emom =
	"wod/?graine=abcdef0123456789&course=hyrox-open&cap=20&format=emom";

test("le minuteur suit l'horloge, la pause et les tours", async ({ page }) => {
	await page.clock.install({ time: new Date("2026-11-20T10:00:00Z") });
	await page.goto(forTime);
	const start = page.getByRole("button", { name: "Lancer", exact: true });
	await expect(start).toBeEnabled();
	await expect(page.locator(".digits")).toHaveText("00:00");
	await expect(page.locator(".status")).toHaveText("Prêt");
	await expect(page.locator("main .button")).toHaveCount(1);

	await start.click();
	await expect(page.locator(".status")).toHaveText("Départ dans");
	await expect(page.locator(".digits")).toHaveText("00:10");

	await page.clock.fastForward(3_000);
	await expect(page.locator(".digits")).toHaveText("00:07");
	await page.getByRole("button", { name: "Pause" }).click();
	await page.clock.fastForward(5_000);
	await expect(page.locator(".digits")).toHaveText("00:07");
	await expect(page.locator(".status")).toHaveText("Pause");

	await page.getByRole("button", { name: "Compter un tour" }).click();
	await page.getByRole("button", { name: "Compter un tour" }).click();
	await expect(page.locator(".rounds")).toHaveText("Tours : 2");

	const results = await new AxeBuilder({ page }).analyze();
	expect(results.violations).toEqual([]);

	await page.getByRole("button", { name: "Reprendre" }).click();
	await page.clock.fastForward(7_000);
	await expect(page.locator(".status")).toHaveText("For Time");
	await expect(page.locator(".digits")).toHaveText("00:00");
	await page.clock.fastForward(5_000);
	await expect(page.locator(".digits")).toHaveText("00:05");
});

test("EMOM affiche l'exercice en cours, Intervalles le travail", async ({
	page,
}) => {
	await page.goto(emom);
	await expect(page.locator(".digits")).toHaveText("01:00");
	await expect(page.locator(".current")).not.toBeEmpty();

	await page.goto(
		"wod/?graine=abcdef0123456789&course=hyrox-open&cap=20&format=intervalles",
	);
	await expect(page.locator(".digits")).toHaveText("00:40");
	await expect(page.locator(".status")).toHaveText("Prêt");
	await expect(page.locator(".current")).not.toBeEmpty();
});

test("les boutons du minuteur font au moins 44 px", async ({ page }) => {
	await page.goto(forTime);
	await page.getByRole("button", { name: "Lancer", exact: true }).click();
	for (const name of ["Pause", "Compter un tour"]) {
		const box = await page.getByRole("button", { name }).boundingBox();
		expect(box?.height).toBeGreaterThanOrEqual(44);
		expect(box?.width).toBeGreaterThanOrEqual(44);
	}
});

test("l'écran reste allumé pendant la séance, puis peut se rendormir", async ({
	page,
}) => {
	// Faux Wake Lock : compte les demandes encore tenues.
	await page.addInitScript(() => {
		const held = { count: 0 };
		Object.assign(window, { heldLocks: held });
		Object.defineProperty(navigator, "wakeLock", {
			value: {
				request: async () => {
					held.count += 1;
					const sentinel = {
						released: false,
						release: async () => {
							if (sentinel.released) return;
							sentinel.released = true;
							held.count -= 1;
						},
					};
					return sentinel;
				},
			},
		});
	});
	const heldLocks = () =>
		page.evaluate(
			() =>
				(window as unknown as { heldLocks: { count: number } }).heldLocks.count,
		);
	await page.clock.install({ time: new Date("2026-11-20T10:00:00Z") });
	await page.goto(forTime);
	expect(await heldLocks()).toBe(0);
	await page.getByRole("button", { name: "Lancer", exact: true }).click();
	await expect.poll(heldLocks).toBe(1);
	await page.getByRole("button", { name: "Pause" }).click();
	await page.getByRole("button", { name: "Reprendre" }).click();
	await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
	expect(await heldLocks()).toBe(1);

	await page.clock.fastForward(21 * 60_000);
	await expect(page.locator(".status")).toHaveText("Terminé");
	await expect.poll(heldLocks).toBe(0);
});
