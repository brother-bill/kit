/**
 * The starfield, precomputed.
 *
 * Deterministic on purpose: a seeded generator run at module load, not
 * `Math.random()` at render. The same sky every time means a VRT baseline is
 * possible at all, and SSR and the client agree on the markup.
 *
 * Sizes and opacities are deliberately NOT subtle. The first cut of this used
 * 0.4-0.9px stars drifting 40px over 70s — about half a pixel per second — and
 * the operator's report was that nothing appeared to move at all. It didn't:
 * the motion was below the threshold of perception. These values are the ones
 * that read.
 */

export interface Star {
    /** Position in the sky's own coordinate space (see SKY_W / SKY_H). */
    x: number;
    y: number;
    r: number;
    /** Resting opacity; the twinkle animation swings around it. */
    o: number;
    /** Seconds, so neighbouring stars never pulse in lockstep. */
    delay: number;
    dur: number;
}

/**
 * The sky is drawn larger than the viewport and offset, so the parallax
 * layers can travel a few hundred pixels without an edge ever entering frame.
 */
export const SKY_W = 1800;
export const SKY_H = 2400;

/** Mulberry32 — small, fast, and identical across engines. */
function seeded(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function build(
    rand: () => number,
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
            delay: Math.round(rand() * 600) / 100,
            dur: Math.round((durMin + rand() * (durMax - durMin)) * 100) / 100,
        });
    }
    return out;
}

const rand = seeded(20260907);

/** Three parallax planes. Far is dense and small, near is sparse and large. */
export const STARS_FAR: Star[] = build(rand, 130, 0.9, 1.6, 0.35, 0.7, 4.5, 8);
export const STARS_MID: Star[] = build(rand, 70, 1.5, 2.4, 0.55, 0.9, 3, 5.5);
export const STARS_NEAR: Star[] = build(rand, 26, 2.4, 3.6, 0.75, 1, 2, 3.6);

/**
 * The handful of bright stars with a halo. These are what the eye actually
 * catches — 226 small stars twinkling read as texture, not as a night sky.
 */
export const BEACONS: Star[] = build(rand, 9, 1.8, 2.1, 0.9, 1, 3, 5);

/** Streaks. Mostly absent: the keyframes hold them invisible for ~86% of the cycle. */
export interface Shooter {
    x: number;
    y: number;
    delay: number;
}
export const SHOOTERS: readonly Shooter[] = [
    { x: 1180, y: 120, delay: 3 },
    { x: 980, y: 520, delay: 11 },
    { x: 1320, y: 860, delay: 19 },
];
