import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("le duel se lit dans l'adresse et change d'un tap", async ({ page }) => {
	await page.goto("comparer/?a=hyrox-open&b=deka-strong");
	await expect(page.locator(".verdict")).toHaveText(
		"DEKA STRONG est la plus accessible des deux.",
	);
	expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

	await page.locator("#coin-b").click();
	await expect(page.locator(".roster button")).toHaveCount(11);
	expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
	await page.locator(".roster").getByRole("button", { name: "ATHX" }).click();
	await expect(page).toHaveURL(/a=hyrox-open&b=athx/);
	await expect(page.locator("#coin-b")).toBeFocused();
	await expect(page.locator("#coin-b")).toContainText("ATHX Games");
	await page.reload();
	await expect(page.locator("#coin-b")).toContainText("ATHX Games");
});

test("le catalogue et la fiche mènent au duel", async ({ page }) => {
	await page.goto("courses/");
	await page
		.getByRole("main")
		.getByRole("link", { name: "Comparer deux courses" })
		.click();
	await expect(page).toHaveURL(/\/comparer\/$/);
	await page.goto("courses/deka-mile/");
	await page
		.getByRole("link", { name: "Comparer avec une autre course" })
		.click();
	await expect(page.locator("#coin-a")).toContainText("DEKA MILE");
});

test("chaque course a sa photo, ou des vagues", async ({ page }) => {
	await page.goto("courses/athx/");
	const photo = page.locator(".hero img");
	await expect(photo).toBeVisible();
	expect(
		await photo.evaluate((img: HTMLImageElement) => img.naturalWidth),
	).toBeGreaterThan(0);
	await page.goto("courses/xenom/");
	await expect(page.locator(".hero svg")).toBeVisible();
});
