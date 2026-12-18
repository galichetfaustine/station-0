// Nom du site centralisé (décision D1) : le changer ici le change partout.
export const SITE = {
	name: "Station 0",
	tagline:
		"Trouve ta première course hybride, et commence à t'y préparer aujourd'hui.",
	lang: "fr",
	/**
	 * Adresse principale (US4.1) : canonique, plan du site et images de partage pointent ici,
	 * y compris sur la copie de secours GitHub Pages. Sans barre finale.
	 */
	url: "https://station-0.vercel.app",
} as const;

/** Entrées de la navigation. Le WOD y est depuis que la page du générateur existe (US3.3). */
export const NAV = [
	{ label: "Courses", path: "/courses/" },
	{ label: "Quiz", path: "/quiz/" },
	{ label: "WOD", path: "/wod/" },
] as const;
