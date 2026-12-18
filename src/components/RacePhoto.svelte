<script lang="ts">
// Photo décorative d'une course, ou des vagues si elle n'existe pas encore.
import { withBase } from "../lib/paths";
import { raceImagePath } from "../lib/race-images";

interface Props {
	slug: string;
	base: string;
	/** La photo est visible dès l'ouverture de la page : pas de chargement différé. */
	eager?: boolean;
}
const { slug, base, eager = false }: Props = $props();
const path = $derived(raceImagePath(slug));
</script>

<span class="photo">
	{#if path}
		<img src={withBase(base, path)} alt="" width="960" height="644" loading={eager ? "eager" : "lazy"} decoding="async" />
	{:else}
		<svg viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
			<path class="a" d="M0 110 C 60 60, 110 65, 160 102 S 260 135, 300 88" />
			<path class="b" d="M0 128 C 70 92, 120 88, 170 118 S 262 136, 300 110" />
			<path class="a" d="M0 146 C 70 128, 130 118, 180 134 S 265 140, 300 132" />
		</svg>
	{/if}
</span>

<style>
	.photo {
		display: block;
		aspect-ratio: 3 / 2;
		overflow: hidden;
		background: var(--color-surface);
	}

	img,
	svg {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	path {
		fill: none;
		stroke-width: 3;
	}

	.a {
		stroke: var(--color-title-b);
	}

	.b {
		stroke: var(--color-title-a);
	}
</style>
