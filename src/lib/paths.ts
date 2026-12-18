// Construit un lien interne à partir de la base du site.
// Sur GitHub Pages la base est "/station-0", en local et dans les tests elle est "/".
export function withBase(base: string, path: string): string {
	const prefix = base.endsWith("/") ? base.slice(0, -1) : base;
	const suffix = path.startsWith("/") ? path : `/${path}`;
	return `${prefix}${suffix}`;
}
