/**
 * The starfield, precomputed.
 *
 * Deterministic on purpose: a seeded generator run at module load, not
 * `Math.random()` at render. The same sky every time means SSR and the client
 * agree on the markup, and a VRT baseline is possible at all.
 *
 * THREE THINGS THIS FILE GETS RIGHT THAT THE FIRST TWO CUTS DID NOT:
 *
 * 1. Density. 244 stars read as scattered dots. A sky reads as a sky at ~640,
 *    and most of that has to be faint dust you never consciously see.
 * 2. Restraint. Every star twinkling is the tell that makes a starfield look
 *    cheap — real skies mostly hold still. Only the mid and near planes
 *    animate, ~40% of the total, and they breathe between 0.35 and 0.85
 *    rather than blinking from 0.08 to 1.
 * 3. Colour. A field of one white is flat. Real stars run blue-white through
 *    amber, and the variation is most of what sells it.
 */

export interface Star {
    x: number;
    y: number;
    r: number;
    /** Resting opacity. Static stars keep it; twinkling stars swing around it. */
    o: number;
    /** Stellar tint — see TINTS. */
    c: string;
    /** Seconds. Only meaningful for the animated planes. */
    delay: number;
    dur: number;
}

/** Drawn larger than the viewport so parallax never walks an edge into frame. */
export const SKY_W = 2200;
export const SKY_H = 2800;

/**
 * Stellar tints, weighted toward warm white. Sampled rather than computed so
 * the palette stays deliberate: cool blue-white for the hot ones, a warm
 * cream majority, and a few amber and rose points for depth.
 */
const TINTS = [
    '#fff6ec', '#fff6ec', '#fff6ec', '#fff6ec', '#fff6ec',
    '#ffffff', '#ffffff',
    '#cfe0ff', '#cfe0ff',
    '#b9d0ff',
    '#ffd9b0',
    '#ffc79a',
    '#ffb9c6',
] as const;

/** Mulberry32 — small, fast, identical across engines. */
function seeded(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const rand = seeded(20260907);

function build(
    count: number,
    rMin: number,
    rMax: number,
    oMin: number,
    oMax: number,
    durMin: number,
    durMax: number,
): Star[] {
    const out: Star[] = [];
    for (let i = 0; i < count; i++) {
        out.push({
            x: Math.round(rand() * SKY_W * 10) / 10,
            y: Math.round(rand() * SKY_H * 10) / 10,
            r: Math.round((rMin + rand() * (rMax - rMin)) * 100) / 100,
            o: Math.round((oMin + rand() * (oMax - oMin)) * 100) / 100,
            c: TINTS[Math.floor(rand() * TINTS.length)],
            delay: Math.round(rand() * 900) / 100,
            dur: Math.round((durMin + rand() * (durMax - durMin)) * 100) / 100,
        });
    }
    return out;
}

/**
 * Dust. 380 stars that never animate — this is the layer that turns a
 * scattering of points into a sky, and it costs nothing to run because
 * nothing about it moves.
 */
export const STARS_DUST: Star[] = build(380, 0.35, 0.85, 0.18, 0.45, 0, 0);

/** Mid plane: a gentle breath, never a blink. */
export const STARS_MID: Star[] = build(180, 0.8, 1.5, 0.4, 0.7, 6, 11);

/** Near plane: fewer, larger, slowest. */
export const STARS_NEAR: Star[] = build(70, 1.4, 2.4, 0.55, 0.9, 8, 14);

/** The bright few, with a halo. These carry the eye. */
export const BEACONS: Star[] = build(12, 1.6, 2.2, 0.85, 1, 7, 12);

/**
 * Comets.
 *
 * The previous version was a static `<line>` that slid across on a transform —
 * a sliding sprite, not an animated comet, and it looked exactly like one. A
 * real streak has a head that leads, a tail that stretches out behind it and
 * retracts as it fades, and an intensity envelope over its whole life. That
 * takes a head, a tail with its own transform-origin, and three staggered
 * animations; see the stylesheet.
 */
export interface Comet {
    x: number;
    y: number;
    /** Degrees. Varying the angle stops them reading as one repeated asset. */
    angle: number;
    /** Tail length in sky units. */
    len: number;
    delay: number;
    dur: number;
}

export const COMETS: readonly Comet[] = [
    { x: 1620, y: 240, angle: 27, len: 210, delay: 4, dur: 19 },
    { x: 1180, y: 900, angle: 19, len: 160, delay: 13, dur: 23 },
    { x: 1900, y: 1420, angle: 34, len: 250, delay: 26, dur: 31 },
];
