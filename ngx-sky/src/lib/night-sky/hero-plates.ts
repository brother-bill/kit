import type { SkyMood } from './night-sky-gl';

/**
 * PAINTED PLATES — where generated or commissioned artwork drops into the hero.
 *
 * The procedural sky is good at atmosphere and bad at architecture. Domain-
 * warped fBm makes convincing gas; a hundred lines of trigonometry does not
 * make a building anyone recognises, and the honest verdict on the last attempt
 * was that it lacked the fidelity of the reference. That is not a parameter
 * problem, it is the same renderer-ceiling argument that retired the SVG star
 * field — you cannot tune your way to a hand-painted skyline.
 *
 * So this is the other half of the composition: raster art for the things that
 * have to be painted, kept in LAYERS rather than as one image, because the
 * layering is what the reference is actually doing. A skyline with branches
 * painted into it is a picture of a place. A skyline with branches held in
 * front of it, moving at their own rate, is a window.
 *
 * ---------------------------------------------------------------- how to use
 *
 * 1. Generate at 2560px wide minimum (3840 if the budget allows) and upscale
 *    before export — an un-upscaled 1MP generation stretched across a 2560px
 *    hero is most of what "lacks fidelity" means in practice.
 * 2. Split the painting into plates with an edit model ("remove the foreground
 *    branches, paint what is behind them"), exporting each with transparency.
 * 3. Export AVIF with a WebP sibling. A five-plate scene should land under
 *    ~600 kB total; a video loop of the same scene is 8-15 MB.
 * 4. Drop the files in `public/hero/` and fill in the scene below.
 *
 * The full prompt pack, plate list and naming convention live in
 * `guidelines/frontend/hero-plates.md`.
 *
 * ------------------------------------------------------------------ contract
 *
 * A mood with a scene here renders THESE PLATES AND NOT THE SHADER — the two
 * are alternatives, not layers, and running both would pay for the field twice
 * to have it hidden. A mood with no scene keeps the procedural sky it has
 * today, which is why this map starts empty: nothing changes until art exists.
 *
 * The blossom canopy (`../blossom`) is separate and stays on top of either. If
 * your painted plates come with their own foreground branches, drop
 * `<app-blossom />` from the page rather than stacking two canopies.
 */
export interface HeroPlate {
    /** Served from `public/`, so `/hero/skyline-far.avif`. */
    src: string;
    /**
     * Parallax depth. 0 never moves (sky, moon); 1 moves most (nearest plate).
     * This is a DEPTH, not a distance in pixels — the pixel budget is one
     * number in the stylesheet, so the whole scene retunes from one place.
     */
    depth: number;
    /**
     * Optional emissive plate, blended `screen` over this one and breathed.
     * This is how window lights animate without a video: paint the lit windows
     * on transparent, and modulate that layer instead of the whole image.
     */
    lights?: string;
    /** Alt is always empty — every plate here is decorative by definition. */
    dim?: number;
}

export interface HeroScene {
    /**
     * The art's native aspect. The compositor covers the viewport, so a plate
     * painted at 16:9 shown at 21:9 is cropped top and bottom rather than
     * stretched — state it and nothing squashes.
     */
    aspect: number;
    /** Back to front. Order in this array is paint order. */
    plates: readonly HeroPlate[];
}

/**
 * Empty on purpose. Every mood falls through to the procedural sky until real
 * art lands, so this file changes the page only when there is something better
 * to show — see the contract above.
 *
 * Example of a filled scene, for when there is:
 *
 *   aurora: {
 *       aspect: 2560 / 1440,
 *       plates: [
 *           { src: '/hero/sky.avif',          depth: 0.00 },
 *           { src: '/hero/skyline-far.avif',  depth: 0.10, lights: '/hero/lights-far.avif' },
 *           { src: '/hero/skyline-mid.avif',  depth: 0.22, lights: '/hero/lights-mid.avif' },
 *           { src: '/hero/skyline-near.avif', depth: 0.38, lights: '/hero/lights-near.avif' },
 *       ],
 *   },
 */
export const HERO_SCENES: Partial<Record<SkyMood, HeroScene>> = {};

/**
 * THE VIEW FROM HARISSA, mounted along the bottom of the hero.
 *
 * Not a HeroScene — those replace the shader outright. This is one plate
 * standing in for everything that is a PLACE, while the shader keeps the sky
 * above it. That split is the point: the bay, the city and the pines are the
 * part a photograph does better than trigonometry, and the sky is the part that
 * has to hold 8,920 real stars and turn when you drag it.
 *
 * ------------------------------------------------------------ the composition
 *
 * Read the bands in this order, because a skyline put them the other way round
 * and this file's previous occupant was written for a skyline:
 *
 *   0 - 40%   the sea, running to the plate's top edge
 *   40 - 65%  the city, lit, along the curve of the bay
 *   65 - 100% pines and the balustrade terrace, near-silhouette
 *
 * The water is at the TOP. The foreground is trees. Two consequences: the
 * plate's top edge is sea rather than roofline, which is why it can dissolve
 * into a night sky without a visible seam; and the band under the hero copy is
 * foliage, measured at 1.3x our night ground, which is the darkest and quietest
 * thing in the frame and exactly what that band needs.
 *
 * ------------------------------------------------------------- the stars rule
 *
 * The plate is OPAQUE where it is painted. The previous plate faded in over
 * three quarters of its height so it could dissolve into the sky, and the star
 * field behind it showed through the buildings — stars visible through solid
 * masonry across most of the skyline. A backdrop that the sky shines through is
 * not a backdrop. The fade is now confined to the top ~14%, where the plate is
 * open water and there is nothing to see through it anyway.
 */
export interface CityPlate {
    avif: string;
    webp: string;
    /** Intrinsic aspect, so the layout can reserve its box before it loads. */
    aspect: number;
}

export const NIGHT_CITY_PLATE: CityPlate | null = {
    avif: '/hero/bay-night.avif',
    webp: '/hero/bay-night.webp',
    aspect: 2560 / 1254,
};

/**
 * The same view by day, for light mode.
 *
 * The same place at a different hour rather than a different place, which is
 * what every earlier pairing got wrong: the night plate was one city and the
 * golden-hour plate was another, and switching the theme moved you somewhere
 * else. Here the headland, the bay and the terrace are in the same position in
 * both, so the toggle reads as time passing.
 *
 * NOTE: this source is 1024px wide against the night plate's 2560. It is the
 * compressed copy that was to hand, and above about 1440px of viewport it will
 * go soft. Replace it with a full-resolution export of the same photograph; the
 * wiring does not change.
 */
export const DUSK_CITY_PLATE: CityPlate | null = {
    avif: '/hero/bay-day.avif',
    webp: '/hero/bay-day.webp',
    aspect: 1024 / 500,
};

export function sceneFor(mood: SkyMood): HeroScene | null {
    return HERO_SCENES[mood] ?? null;
}

/**
 * Pointer parallax, delivered to subscribers.
 *
 * NOT as custom properties on `<html>`, which is what this did first and which
 * turned out to be the single most expensive thing on the page. A custom
 * property on the root element invalidates style for everything that could
 * inherit it, so writing one per frame bought a full style recalculation, a
 * layout, a prepaint and a LAYERIZE on every frame. A DevTools trace put
 * Layerize at 214 events averaging 10.15ms — 2.2 seconds out of a 5.3 second
 * recording, 41% of the renderer's main thread — for two decorative layers
 * that between them needed one transform each.
 *
 * Subscribers write their own element's transform instead. That invalidates
 * exactly the element being moved, which is the whole point of a transform.
 *
 * One pointer listener for the page however many subscribers there are, and
 * one rAF write per frame however many events arrive in it.
 */
export type ParallaxListener = (x: number, y: number) => void;

const listeners = new Set<ParallaxListener>();
let stopParallax: (() => void) | null = null;

export function onParallax(fn: ParallaxListener): () => void {
    listeners.add(fn);
    if (!stopParallax) stopParallax = install();
    return () => {
        listeners.delete(fn);
        if (listeners.size === 0) {
            stopParallax?.();
            stopParallax = null;
        }
    };
}

function install(): () => void {
    let raf = 0;
    let px = 0;
    let py = 0;
    let dirty = false;

    const write = (): void => {
        raf = 0;
        dirty = false;
        for (const fn of listeners) fn(px, py);
    };

    const schedule = (): void => {
        if (dirty) return;
        dirty = true;
        raf = requestAnimationFrame(write);
    };

    const onMove = (e: PointerEvent): void => {
        px = (e.clientX / window.innerWidth) * 2 - 1;
        py = (e.clientY / window.innerHeight) * 2 - 1;
        schedule();
    };

    // Ease back to centre when the pointer leaves, rather than freezing the
    // scene mid-lean — a parked offset reads as a rendering bug.
    const onLeave = (): void => {
        px = 0;
        py = 0;
        schedule();
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);

    return () => {
        if (raf) cancelAnimationFrame(raf);
        window.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerleave', onLeave);
    };
}
