/**
 * The city, as SVG — the light-mode base layer.
 *
 * Exactly the role `night-sky.data.ts` plays for the dark mode: a complete,
 * server-rendered picture that stands on its own when WebGL is missing, the
 * context is lost, the chunk fails, or motion is off. The shader draws the
 * same scene better; this one is never an empty box.
 *
 * Generated from a seeded PRNG at module load rather than hand-drawn, for the
 * same reason the star field is: the numbers have to be identical on the
 * server and in the browser or hydration reports a mismatch on every path.
 */

export const CITY_W = 1440;
export const CITY_H = 900;

/** Where the city meets the sky: 84% down, matching the shader's HORIZON of
 *  -0.34 in uv units. The two pictures have to agree, because the shader
 *  cross-fades in over this one. */
export const CITY_HORIZON = 756;

/** Deterministic, cheap, and good enough for a skyline. */
function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export interface CityLayer {
    /** A single closed polygon: the roofline across, then down and back. */
    d: string;
    /** Aerial perspective — how far this layer is mixed into the sky. */
    haze: number;
}

export interface CityWindow {
    x: number;
    y: number;
    w: number;
    h: number;
    /** Seconds; staggered so the lights never breathe as one. */
    delay: number;
}

/**
 * One depth of skyline. Flat tops per column is the whole trick — it is what
 * separates architecture from noise; one column in twenty gets a spire, which
 * is what stops the result reading as a bar chart.
 */
function buildLayer(seed: number, cellW: number, baseH: number, haze: number): CityLayer {
    const rand = mulberry32(seed);
    const bleed = 60;
    const cols = Math.ceil((CITY_W + bleed * 2) / cellW);

    const tops: number[] = [];
    for (let i = 0; i < cols; i++) {
        const r = rand();
        let h = baseH * (0.32 + 0.68 * r);
        if (rand() > 0.955) h *= 1.4;
        tops.push(CITY_HORIZON - h);
    }

    let d = `M ${-bleed} ${CITY_H} L ${-bleed} ${tops[0].toFixed(1)}`;
    for (let i = 0; i < cols; i++) {
        const x = -bleed + (i + 1) * cellW;
        d += ` L ${x.toFixed(1)} ${tops[i].toFixed(1)}`;
        if (i + 1 < cols) d += ` L ${x.toFixed(1)} ${tops[i + 1].toFixed(1)}`;
    }
    d += ` L ${CITY_W + bleed} ${CITY_H} Z`;

    return { d, haze };
}

/** Far to near. Haze falls as the buildings approach — that IS the depth cue. */
export const CITY_LAYERS: readonly CityLayer[] = [
    buildLayer(0x5eed01, 104, 61, 0.7),
    buildLayer(0x5eed02, 70, 86, 0.44),
    buildLayer(0x5eed03, 47, 117, 0.16),
];

/**
 * Lit windows on the nearest layer only. Depth again: you cannot read a window
 * across a mile of evening air.
 *
 * These are generated across the full band and then CLIPPED to the near
 * layer's own path in the template. Clipping rather than height-matching is
 * what guarantees no window ever floats in the sky above its building — the
 * silhouette is the authority on its own shape, and asking the roofline twice
 * is how the two answers drift apart.
 */
export const CITY_WINDOWS: readonly CityWindow[] = (() => {
    const rand = mulberry32(0x5eed11);
    const out: CityWindow[] = [];
    const cellW = 47;
    const cols = Math.ceil((CITY_W + 120) / cellW);
    for (let c = 0; c < cols; c++) {
        const left = -60 + c * cellW;
        for (let row = 0; row < 8; row++) {
            for (let k = 0; k < 2; k++) {
                if (rand() > 0.16) continue;
                out.push({
                    x: left + 13 + k * 17,
                    y: CITY_HORIZON - 152 + row * 20,
                    w: 6,
                    h: 9,
                    delay: Math.round(rand() * 90) / 10,
                });
            }
        }
    }
    return out;
})();
