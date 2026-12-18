import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("l'en-tête mène au quiz et signale la page", async ({ page }) => {
	await page.goto("./");
	const nav = page.getByRole("navigation", { name: "Navigation principale" });
	await nav.getByRole("link", { name: "Quiz" }).click();
	await expect(page).toHaveURL(/\/quiz\/$/);
	await expect(page.getByRole("heading", { level: 1 })).toHaveText("Quiz");
	await expect(nav.getByRole("link", { name: "Quiz" })).toHaveAttribute(
		"aria-current",
		"page",
	);
});

test("un clic répond et passe à la suite, sans bouton à valider", async ({
	page,
}) => {
	await page.goto("quiz/");
	await expect(page.locator("#quiz-progress")).toHaveText("Question 1 sur 7");
	await expect(
		page.getByRole("group", { name: /Courir 5 km sans t'arrêter/ }),
	).toBeVisible();
	await expect(page.getByRole("button", { name: "Retour" })).toBeHidden();

	// Au clavier : on se place sur la réponse, Entrée la choisit.
	await page.getByRole("button", { name: "Faisable mais dur" }).focus();
	await page.keyboard.press("Enter");
	await expect(page.locator("#quiz-progress")).toHaveText("Question 2 sur 7");
	await expect(page.locator("#quiz-question")).toBeFocused();
	await expect(page).toHaveURL(/course=faisable/);
	await expect(page).toHaveURL(/etape=2/);

	await page.getByRole("button", { name: "Retour" }).click();
	await expect(page.locator("#quiz-progress")).toHaveText("Question 1 sur 7");
	const chosen = page.getByRole("button", { name: "Faisable mais dur" });
	await expect(chosen).toHaveAttribute("aria-pressed", "true");
	await page.reload();
	await expect(chosen).toHaveAttribute("aria-pressed", "true");
});

test("chaque question tient dans l'écran d'un téléphone", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 664 });
	await page.goto("quiz/");
	for (let question = 1; question <= 7; question += 1) {
		await expect(page.locator("#quiz-progress")).toHaveText(
			`Question ${question} sur 7`,
		);
		const extra = await page.evaluate(
			() => document.documentElement.scrollHeight - window.innerHeight,
		);
		expect(extra).toBeLessThanOrEqual(0);
		for (const answer of await page.locator(".answer").all())
			expect((await answer.boundingBox())?.height).toBeGreaterThanOrEqual(44);
		await page.locator(".answer").first().click();
	}
	await expect(page.locator("#recommandation")).toBeFocused();
});

test.describe("sans JavaScript", () => {
	test.use({ javaScriptEnabled: false });

	test("les sept questions du §7 sont dans la page", async ({ page }) => {
		await page.goto("quiz/");
		await expect(page.locator("legend")).toHaveCount(7);
		await expect(page.locator("legend").nth(3)).toContainText(
			"Le mouvement le plus technique que tu maîtrises",
		);
		await expect(
			page.getByRole("button", { name: "Voir ma course" }),
		).toBeVisible();
	});
});

const reference =
	"quiz/?course=faisable&force=regulierement&cardio=souvent&gym=boxJumps&format=duo&objectif=chrono&zone=frontaliers";

test("terminer les 7 questions montre la course, et l'adresse redonne le même résultat", async ({
	page,
}) => {
	await page.goto("quiz/");
	await expect(page.locator("#quiz-progress")).toHaveText("Question 1 sur 7");
	for (const answer of [
		"Faisable mais dur",
		"Régulièrement",
		"Souvent, 20 min et plus",
		"Box jumps",
		"À deux",
		"Me tester sur un chrono",
		"France et pays frontaliers",
	]) {
		await page.getByRole("button", { name: answer }).click();
	}
	await expect(
		page.getByRole("heading", { level: 2, name: "Deadly Dozen" }),
	).toBeVisible();
	await expect(page.getByText("Score : 100 %")).toBeVisible();
	await expect(page).toHaveURL(/course=faisable/);
	await expect(page).not.toHaveURL(/etape=/);
	await expect(page.locator("main .button")).toHaveCount(1);

	await page.getByRole("link", { name: "Modifier mes réponses" }).click();
	await expect(page.locator("#quiz-progress")).toHaveText("Question 1 sur 7");
	await expect(
		page.getByRole("button", { name: "Faisable mais dur" }),
	).toHaveAttribute("aria-pressed", "true");
});

test("l'adresse du résultat redonne Deadly Dozen, l'alternative et le lien WOD", async ({
	page,
}) => {
	await page.goto(reference);
	await expect(
		page.getByRole("heading", { level: 2, name: "Deadly Dozen" }),
	).toBeVisible();
	await expect(page.locator("article li")).toHaveText(["Course", "Force"]);
	await expect(
		page.getByRole("heading", { name: "Point d'attention" }),
	).toHaveCount(0);
	await expect(page.getByRole("link", { name: "DEKA MILE" })).toHaveAttribute(
		"href",
		/\/courses\/deka-mile\/$/,
	);
	await expect(
		page.getByRole("link", { name: "Voir la fiche" }),
	).toHaveAttribute("href", /\/courses\/deadly-dozen\/$/);
	const results = await new AxeBuilder({ page }).analyze();
	expect(results.violations).toEqual([]);

	await page.getByRole("link", { name: "WOD pour progresser" }).click();
	await expect(page).toHaveURL(/\/wod\/\?course=deadly-dozen$/);
	await expect(page.locator("[data-reel=course]")).toContainText(
		"Deadly Dozen",
	);
	await expect(page.locator("[data-reel=course]")).toContainText("gardé");
	await expect(page.getByRole("heading", { level: 1 })).toHaveText(
		"Tire ton WOD.",
	);
	await expect(
		page.getByRole("navigation").getByRole("link", { name: "WOD" }),
	).toHaveAttribute("aria-current", "page");
});

test("sous 40 %, on montre la plus accessible et le message honnête", async ({
	page,
}) => {
	await page.goto(
		"quiz/?course=pasEncore&force=regulierement&cardio=jamais&gym=aucun&format=solo&objectif=kiffer&zone=frontaliers",
	);
	await expect(
		page.getByText("Pas encore, mais voici par où commencer"),
	).toBeVisible();
	await expect(
		page.getByRole("heading", { level: 2, name: "DEKA STRONG" }),
	).toBeVisible();
	await expect(
		page.getByRole("heading", { name: "Point d'attention" }),
	).toBeVisible();
	await expect(page.getByRole("heading", { name: "Alternative" })).toHaveCount(
		0,
	);
	await expect(page.locator("main .button")).toHaveCount(1);
	await expect(
		page.getByRole("link", { name: "WOD pour progresser" }),
	).toHaveAttribute("href", /\/wod\/\?course=deka-strong$/);
});

test("en mode clair, le quiz reste un écran encre", async ({ page }) => {
	await page.emulateMedia({ colorScheme: "light" });
	await page.goto("quiz/");
	await expect(page.locator("body")).toHaveCSS(
		"background-color",
		"rgb(26, 26, 26)",
	);
	await expect(page.locator("body")).toHaveCSS("color", "rgb(255, 255, 255)");
	await expect(page.locator(".site-header")).toHaveCSS(
		"color",
		"rgb(255, 255, 255)",
	);
	const question = page.locator("#quiz-question");
	await expect(question).toBeVisible();
	expect(
		await question.evaluate((el) =>
			Number.parseFloat(getComputedStyle(el).fontSize),
		),
	).toBeGreaterThanOrEqual(32);

	await page.goto(reference);
	const band = page.locator("header.band");
	await expect(band).toHaveCSS("background-color", "rgb(69, 82, 206)");
	const name = band.getByRole("heading", { level: 2 });
	await expect(name).toHaveCSS("color", "rgb(255, 255, 255)");
	expect(
		await name.evaluate((el) =>
			Number.parseFloat(getComputedStyle(el).fontSize),
		),
	).toBeGreaterThanOrEqual(50);
	await expect(page.locator("main .button")).toHaveCount(1);
	expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

	await page.goto("courses/");
	await expect(page.locator("body")).toHaveCSS(
		"background-color",
		"rgb(26, 26, 26)",
	);
});

test.describe("sans JavaScript", () => {
	test.use({ javaScriptEnabled: false });

	test("les 7 questions s'affichent et le formulaire écrit l'adresse", async ({
		page,
	}) => {
		await page.goto("quiz/");
		await expect(page.locator("legend")).toHaveCount(7);
		await expect(page.getByText("Muscle-up")).toBeVisible();
		await page.getByRole("radio", { name: "Facile" }).check();
		await page.getByRole("radio", { name: "Un peu en salle" }).check();
		await page.getByRole("radio", { name: "De temps en temps" }).check();
		await page.getByRole("radio", { name: "Burpees" }).check();
		await page.getByRole("radio", { name: "À deux" }).check();
		await page.getByRole("radio", { name: "Finir et kiffer" }).check();
		await page.getByRole("radio", { name: "France uniquement" }).check();
		await page.getByRole("button", { name: "Voir ma course" }).click();
		await expect(page).toHaveURL(/course=facile/);
		await expect(page).toHaveURL(/force=unPeu/);
		await expect(page).toHaveURL(/cardio=parfois/);
		await expect(page).toHaveURL(/gym=burpees/);
		await expect(page).toHaveURL(/format=duo/);
		await expect(page).toHaveURL(/objectif=kiffer/);
		await expect(page).toHaveURL(/zone=france/);
	});
});
