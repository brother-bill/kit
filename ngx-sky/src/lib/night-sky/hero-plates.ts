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

export function sceneFor(mood: SkyMood): HeroScene | null {
    return HERO_SCENES[mood] ?? null;
}

/**
 * Pointer parallax, published as two custom properties on `<html>`.
 *
 * ONE listener for the whole page, and every layer reads the same pair with its
 * own depth multiplier. The alternative — a listener per layer — is the same
 * work done five times and five chances for the layers to disagree about where
 * the pointer is.
 *
 * Values are normalised to -1..1 from the viewport centre and written on a rAF,
 * so a pointermove storm costs one style write per frame rather than one per
 * event. Returns a teardown; returns a no-op teardown when there is no pointer
 * worth tracking (coarse input, or motion switched off by the caller).
 */
let parallaxUsers = 0;
let stopParallax: (() => void) | null = null;

export function startParallax(): () => void {
    // Reference counted, because two layers legitimately want this at once —
    // the plate compositor and the blossom canopy — and they must not each
    // install a pointermove listener writing the same two properties. Callers
    // get a teardown that only really tears down when the last one leaves.
    parallaxUsers += 1;
    if (!stopParallax) stopParallax = install();

    let released = false;
    return () => {
        if (released) return;
        released = true;
        parallaxUsers -= 1;
        if (parallaxUsers === 0) {
            stopParallax?.();
            stopParallax = null;
        }
    };
}

function install(): () => void {
    const root = document.documentElement;

    let raf = 0;
    let px = 0;
    let py = 0;
    let dirty = false;

    const write = (): void => {
        raf = 0;
        dirty = false;
        root.style.setProperty('--par-x', px.toFixed(4));
        root.style.setProperty('--par-y', py.toFixed(4));
    };

    const onMove = (e: PointerEvent): void => {
        px = (e.clientX / window.innerWidth) * 2 - 1;
        py = (e.clientY / window.innerHeight) * 2 - 1;
        if (dirty) return;
        dirty = true;
        raf = requestAnimationFrame(write);
    };

    // Ease back to centre when the pointer leaves, rather than freezing the
    // scene mid-lean — a parked offset reads as a rendering bug.
    const onLeave = (): void => {
        px = 0;
        py = 0;
        if (!dirty) {
            dirty = true;
            raf = requestAnimationFrame(write);
        }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);

    return () => {
        if (raf) cancelAnimationFrame(raf);
        window.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerleave', onLeave);
        root.style.removeProperty('--par-x');
        root.style.removeProperty('--par-y');
    };
}
