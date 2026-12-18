// Photos des courses (US1.10) : le matériel emblématique, sans personne ni marque.
// Une course absente de cette liste affiche les vagues du site à la place.
const WITH_PHOTO: readonly string[] = [
	"athx",
	"deadly-dozen",
	"deka-fit",
	"deka-mile",
	"deka-strong",
	"hybrid-games",
	"hyrox-doubles",
	"hyrox-open",
];

/** Chemin de la photo d'une course, ou null s'il n'y en a pas encore. */
export function raceImagePath(slug: string): string | null {
	return WITH_PHOTO.includes(slug) ? `/images/courses/${slug}.jpg` : null;
}
