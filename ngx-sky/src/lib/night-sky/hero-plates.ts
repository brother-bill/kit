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
 * The painted skyline, mounted along the bottom of the night hero.
 *
 * Not a full HeroScene — those replace the shader outright. This is one plate
 * that stands in for the DRAWN BUILDINGS only, while the shader keeps the sky
 * above it and the street below it. That split is the point: the buildings are
 * the part a painting does better than trigonometry, and the traffic is the
 * part no still image can do at all.
 *
 * `null` falls back to the procedural skyline.
 */
export interface CityPlate {
    avif: string;
    webp: string;
    /** Intrinsic aspect, so the layout can reserve its box before it loads. */
    aspect: number;
}

export const NIGHT_CITY_PLATE: CityPlate | null = {
    avif: '/hero/skyline-night.avif',
    webp: '/hero/skyline-night.webp',
    aspect: 2048 / 492,
};

/**
 * The same skyline at golden hour, for light mode.
 *
 * A different render rather than a recolour, so it is a different city — but
 * the architectural vocabulary matches (art deco setbacks, water towers, the
 * spire, the trees in the middle distance) and nobody sees both at once.
 *
 * Uncropped: this one arrived without the letterbox the night plate had.
 */
export const DUSK_CITY_PLATE: CityPlate | null = {
    avif: '/hero/skyline-dusk.avif',
    webp: '/hero/skyline-dusk.webp',
    aspect: 2048 / 576,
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
