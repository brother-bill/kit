import { createStats } from './frame-stats';
import { pickDpr } from './render-budget';
import { PANORAMA, type PanoramaStrip } from './panorama';

/**
 * THE SKY, FROM A CATALOGUE.
 *
 * This replaces a procedural star field that drew plausible points at plausible
 * densities and read as noise — because that is what it was. Nothing in it was
 * anything. The renderer was never the ceiling here the way it was for the gas:
 * the ceiling was that the sky had no content.
 *
 * So the stars are now the real ones. 8,920 of them, every star visible to the
 * naked eye from a dark site, at their real positions with their real
 * magnitudes and their real colours. Orion is where Orion is. The Pleiades
 * cluster because they are a cluster. The Milky Way runs where the galaxy runs,
 * because the band is computed from galactic latitude rather than painted on.
 * None of that can be tuned into a random field, and all of it is what
 * "detailed" actually means.
 *
 * It costs 70 kB of binary, fetched once, cached forever, outside the bundle.
 *
 * WHAT THIS IS NOT. Stellarium Web runs `stellarium-web-engine`: C compiled to
 * WASM, megabytes of it, plus streamed star tiles. That is a planetarium
 * application and it is the right answer to a different question. What makes it
 * LOOK the way it does is the catalogue, and the catalogue is small; the
 * renderer underneath is a few hundred lines of point sprites.
 *
 * SIX PASSES, one canvas, one rAF:
 *   1  sky      — Milky Way from real galactic coordinates, airglow, gradient
 *   2  stars    — 8,920 points, magnitude-scaled, B-V coloured, additive
 *   3  figures  — the 88 constellations, faint, fading in when the sky is still
 *   4  transits — satellites and the occasional meteor
 *   5  city     — silhouette, occluding the sky below the horizon
 *   6  traffic  — headlights and tail lights along the road band
 */

export interface StarFieldHandle {
    /** Day or night. Crossfades over about a second; safe to call any time. */
    setDay(day: boolean): void;
    /** Live toggle for the motion preference. Drag keeps working either way. */
    setAnimate(animate: boolean): void;
    destroy(): void;
}

/** Frame cap: 60Hz. See the note above `lastRender` in startStarField. */
const DEFAULT_MAX_FPS = 60;

/** Where a drag may start, unless the consumer names something else. */
const DEFAULT_DRAG_SELECTOR = '[data-sky-drag]';

/**
 * Things with their own click behaviour, which keep it.
 *
 * Generic HTML only. App chrome that should also be undraggable arrives
 * through `StarFieldOptions.nonDraggable` — this renderer does not know the
 * names of its consumer's components.
 */
const INTERACTIVE_SELECTOR = 'a, button, input, select, textarea, summary, [role="button"]';

export interface SkyHover {
    /** Three-letter IAU abbreviation, e.g. 'Ori'. */
    abbr: string;
    x: number;
    y: number;
}

export interface StarFieldOptions {
    /**
     * Drag to look around.
     *
     * Whether a given GESTURE drags is decided per event from `pointerType`,
     * not from here and not from a media query — see `onDown`. This flag only
     * says whether the feature exists at all.
     */
    interactive: boolean;
    /**
     * What to listen on for the drag.
     *
     * NOT the canvas. The canvas is the backdrop and every content band sits
     * above it at z-index 1, covering the whole hero — so a pointerdown lands
     * on a `<section>`, our handler never runs, and the browser helpfully
     * starts a text selection across the headline instead. The listener has to
     * go on an ancestor of both, and skip targets that have their own job.
     */
    surface?: HTMLElement | null;
    /**
     * What marks the region a drag may START in, as a CSS selector matched with
     * `closest` against the event target.
     *
     * The surface above is deliberately huge — an ancestor of every content
     * band — so something narrower has to say where turning the sky is the
     * gesture someone meant. Defaults to `[data-sky-drag]`; a consumer that
     * wants the whole surface draggable can pass its own marker.
     */
    dragSelector?: string;
    /**
     * Extra selectors whose subtrees never start a drag, on top of the built-in
     * list of things with their own click behaviour (links, buttons, form
     * controls, `[role="button"]`).
     *
     * This is where an app names its own chrome — a site header pinned over the
     * hero, say. Those names are the consumer's, not this renderer's, which is
     * why they arrive as an option rather than being hard-coded.
     */
    nonDraggable?: readonly string[];
    /** Ambient drift and twinkle. Off under reduced motion; drag still works. */
    animate: boolean;
    /** Expose GPU/CPU frame time on window.__skyStats. Measurement only. */
    stats?: boolean;
    /**
     * Frame-rate cap. 60 by default; 30 on devices that cannot drag, where
     * nothing but the twinkle moves and the saved frames pay for drawing at
     * the screen's own resolution instead of two-thirds of it.
     */
    maxFps?: number;
    /** Device pixels per frame the canvas may fill — see render-budget.ts. */
    pixelBudget?: number;
    /** Start in daylight (the light theme). */
    day?: boolean;
    /** Where the data lives, so a consumer can host it elsewhere. */
    base?: string;
    /**
     * Called once per frame with the current orientation, so another renderer
     * can share this one's camera. The 3D city uses it: turning your head has
     * to turn the sky and the ground by the SAME angle, or the two are not the
     * same place.
     */
    onFrame?: (yaw: number, pitch: number) => void;
    /**
     * The pointer is over a constellation figure (or has left one: null).
     * Mouse and pen only, only inside the drag zone, and only while the
     * figures are actually showing. `x`/`y` are viewport pixels.
     */
    onHover?: (hit: SkyHover | null) => void;
    /**
     * Draw the shader's own skyline and its traffic.
     *
     * False when the 3D city is mounted, which replaces both. The procedural
     * city invented buildings from a hash and pinned its road to a fixed screen
     * height; see the note at the top of `city-3d.ts` for why neither was
     * fixable in place.
     */
    drawGround?: boolean;
}

/* ------------------------------------------------------------------ constants */

const DEG = Math.PI / 180;

/** North galactic pole, J2000. The Milky Way band is derived from this rather
 *  than drawn, which is why it lands across Cygnus and Sagittarius by itself. */
const NGP_RA = 192.85948 * DEG;
const NGP_DEC = 27.12825 * DEG;

/** Galactic centre, J2000 — the bulge in Sagittarius, far the brightest part
 *  of the band and the reason it is not uniform. */
const GC_RA = 266.405 * DEG;
const GC_DEC = -28.936 * DEG;

/**
 * Equatorial to view space, with DECLINATION ON Y.
 *
 * The natural packing puts declination on Z, but then yaw is a rotation about
 * Z and every camera expression needs a permutation. Rotating the frame once,
 * here, means yaw is a plain rotation about Y for the whole rest of the file.
 */
function toVec(raRad: number, decRad: number): [number, number, number] {
    const cd = Math.cos(decRad);
    return [cd * Math.cos(raRad), Math.sin(decRad), cd * Math.sin(raRad)];
}

/* --------------------------------------------------------------------- shaders */

const SKY_VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
    vUv = aPos;
    gl_Position = vec4(aPos, 0.0, 1.0);
}`;

/**
 * The sky itself: everything that is not a point of light.
 *
 * Per pixel this reconstructs the view ray, rotates it into equatorial space,
 * and asks two questions of it — how far is this direction from the galactic
 * plane, and how far from the galactic centre. That is the entire Milky Way.
 * It is not a texture and not a painted band; it is where the galaxy is.
 */
const SKY_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
uniform vec2  uRes;
uniform float uTime;
uniform float uFocal;
uniform mat3  uViewInv;
uniform float uHorizon;   // screen y of the horizon, 0 bottom .. 1 top
uniform float uGlow;      // city light-pollution strength
uniform float uDay;       // 0 night .. 1 day
uniform sampler2D uMilkyWay;
out vec4 outColor;

// Value noise for the clouds. Small: five octaves, four hashes each, per
// pixel — a fraction of what the nebula cost before it was baked, and the
// clouds have to move, so they cannot be baked.
float chash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(chash(i), chash(i + vec2(1.0, 0.0)), f.x),
               mix(chash(i + vec2(0.0, 1.0)), chash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float cfbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * cnoise(p); p = p * 2.03 + 17.0; a *= 0.5; }
    return v;
}

void main() {
    vec2 ndc = vUv;
    // The inverse of the star vertex shader's projection, so the background
    // and the points agree about which direction each pixel is looking.
    vec3 ray = normalize(uViewInv * vec3(ndc.x * (uRes.x / uRes.y) / uFocal, ndc.y / uFocal, 1.0));

    // Screen-space vertical gradient. Deeper overhead, warmer toward the
    // horizon where the city throws its light back up.
    float sy = (vUv.y * 0.5 + 0.5);
    vec3 col = mix(vec3(0.024, 0.026, 0.058), vec3(0.007, 0.008, 0.024), smoothstep(0.0, 1.0, sy));

    // ---- Milky Way -------------------------------------------------------
    // One fetch, by DIRECTION rather than by screen position, which is why the
    // band still turns with the camera. See MW_FRAG for what this replaced and
    // what it cost.
    float ra = atan(ray.z, ray.x);
    float dec = asin(clamp(ray.y, -1.0, 1.0));
    col += texture(uMilkyWay, vec2(ra / 6.28318530718 + 0.5, dec / 3.14159265359 + 0.5)).rgb;

    // ---- airglow ---------------------------------------------------------
    // Light pollution from the city below: warm, strongest at the horizon,
    // gone by halfway up. This is what ties the sky to the skyline.
    float above = max(0.0, sy - uHorizon);
    col += vec3(0.20, 0.12, 0.07) * uGlow * exp(-above * 13.0);

    // ---- reading scrim ---------------------------------------------------
    // A soft ellipse of shade under the copy column. A CONTRAST DEVICE, not a
    // mood one: brightening the galaxy put the hero's smallest line under AA,
    // and the alternatives were changing a type ramp shared with three other
    // pages or undoing the reason the galaxy is there.
    float sxn = (vUv.x * 0.5 + 0.5) - 0.42;
    float syn = sy - 0.54;
    float scrim = exp(-(sxn * sxn / 0.095 + syn * syn / 0.12));
    col *= 1.0 - 0.70 * scrim;

    // ---- day ------------------------------------------------------------
    // The same sky, lit. A blue that deepens overhead, a sun high behind the
    // viewer's right shoulder, and a sheet of cumulus on a plane above the
    // camera, projected along the ray so it goes flat toward the horizon
    // the way a real cloud deck does. It turns with the drag like the
    // stars do, because it is in ray space, not screen space.
    if (uDay > 0.001) {
        float el = ray.y;
        vec3 zenith = vec3(0.26, 0.50, 0.90);
        vec3 horizon = vec3(0.78, 0.87, 0.96);
        vec3 day = mix(horizon, zenith, smoothstep(-0.05, 0.75, el));
        vec3 sun = normalize(vec3(0.95, 0.62, -0.45));
        float s = max(dot(ray, sun), 0.0);
        day += vec3(1.0, 0.96, 0.88) * (pow(s, 700.0) * 1.4 + pow(s, 14.0) * 0.18 + pow(s, 3.0) * 0.06);
        if (el > 0.01) {
            vec2 cp = ray.xz / (el + 0.14) * 1.5 + vec2(uTime * 0.010, uTime * 0.004);
            float n = cfbm(cp * 0.85);
            float cover = smoothstep(0.50, 0.70, n) * smoothstep(0.01, 0.22, el);
            float thick = smoothstep(0.58, 0.95, n);
            vec3 cloud = mix(vec3(0.99, 0.99, 1.0), vec3(0.78, 0.81, 0.87), thick);
            day = mix(day, cloud, cover * 0.95);
        }
        // A pale haze behind the copy, so the ink reads: the night scrim's
        // job, done the other way round.
        day = mix(day, vec3(0.95, 0.97, 1.0), 0.40 * scrim);
        col = mix(col, day, uDay);
    }

    outColor = vec4(col, 1.0);
}`;


/**
 * THE MILKY WAY, BAKED ONCE.
 *
 * This used to be evaluated per pixel per frame: four calls to a five-octave 3D
 * fBm, about 160 hash evaluations for every pixel on screen. At 2.9 megapixels
 * that is roughly 460 million hashes per frame, and it measured at 366ms —
 * under three frames a second.
 *
 * Stellarium is fast for exactly this reason: its galaxy is a texture. So is
 * this one now. The same field is rendered once, at startup, into a 2048x1024
 * equirectangular map, and the sky shader does one texture fetch where it used
 * to do a hundred and sixty hashes. Nothing about the result changes — it is
 * the identical function, sampled once instead of continuously — and the band
 * still rotates correctly because the lookup is by DIRECTION, not by screen
 * position.
 *
 * The one thing lost is the slow internal drift the clouds had. It was
 * invisible against the camera's own motion and it is what made the field
 * impossible to cache.
 */
const MW_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
uniform vec3 uNgp;
uniform vec3 uGc;
out vec4 outColor;

float hash13(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
}

float vnoise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
        mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x),
            mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
        mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x),
            mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y),
        f.z);
}

float fbm(vec3 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * vnoise(p); p *= 2.06; a *= 0.5; }
    return v;
}

void main() {
    // Equirectangular: u is right ascension, v is declination.
    float ra = (vUv.x - 0.5) * 6.28318530718;
    float dec = (vUv.y - 0.5) * 3.14159265359;
    float cd = cos(dec);
    vec3 ray = vec3(cd * cos(ra), sin(dec), cd * sin(ra));

    float b = asin(clamp(dot(ray, uNgp), -1.0, 1.0));
    float toCentre = acos(clamp(dot(ray, uGc), -1.0, 1.0));
    float bulge = exp(-toCentre * toCentre * 1.8);

    float band = exp(-(b * b) / (0.075 + 0.10 * bulge));
    band *= 0.45 + 0.85 * fbm(ray * 7.0);
    band *= 0.75 + 0.5 * fbm(ray * 21.0);
    band *= 0.55 + 1.5 * bulge;

    // The Great Rift: dark dust lanes splitting the band lengthways. Without
    // these the Milky Way reads as an airbrushed smear.
    band *= 1.0 - smoothstep(0.42, 0.72, fbm(ray * 9.0 + 41.0)) * 0.72;

    vec3 cool = vec3(0.55, 0.62, 0.86);
    vec3 warm = vec3(0.92, 0.80, 0.62);
    vec3 col = mix(cool, warm, bulge * 0.8 + 0.15) * band * 0.30;

    // A faint, very broad wash so the empty quarters are not flat. Baked in
    // here rather than costing a fourth fbm at run time.
    col += vec3(0.020, 0.020, 0.034) * fbm(ray * 2.2) * 0.6;

    outColor = vec4(col, 1.0);
}`;

/**
 * One star.
 *
 * Size and brightness both come from magnitude, and the relationship is not
 * linear: the eye's response is, roughly, and the catalogue's magnitudes are
 * already logarithmic in flux, so a linear ramp in magnitude is closer to right
 * than the physically-correct 10^(-0.4m) — which puts Sirius at four hundred
 * times Polaris and blows the top of the range out.
 */
const STAR_VERT = `#version 300 es
in vec3  aDir;
in float aMag;
in float aCi;

uniform mat3  uView;
uniform float uFocal;
uniform vec2  uRes;
uniform float uDpr;
uniform float uTime;
uniform float uTwinkle;

out vec3  vTint;
out float vBright;
out float vSpike;

void main() {
    vec3 v = uView * aDir;
    // Behind the camera, or so near the edge the projection explodes.
    if (v.z <= 0.03) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        gl_PointSize = 0.0;
        return;
    }

    vec2 p = vec2(v.x / v.z * uFocal / (uRes.x / uRes.y), v.y / v.z * uFocal);
    gl_Position = vec4(p, 0.0, 1.0);

    // 6.8 is a hair past the catalogue's 6.5 limit so the faintest stars are
    // dim rather than absent.
    float t = clamp((6.8 - aMag) / 8.2, 0.0, 1.0);

    // TWO different curves, and the split is the whole trick. Brightness uses a
    // shallow exponent so the faint majority — which is most of the catalogue
    // and all of the texture — stays visible as dust. Size uses a steep one so
    // only the few dozen genuinely bright stars grow a disc. A single curve
    // does one of those jobs and ruins the other: the first cut ran pow(t, 1.7)
    // for both and rendered 8,000 stars at three thousandths of full
    // brightness, which is a black screen with a constellation diagram on it.
    vBright = pow(t, 0.58) * 1.45;
    // The floor is not cosmetic, and it has now been wrong in both directions.
    //
    // Too small and the rasteriser gives the point so few samples that none
    // land near its centre, so a star with a tight Gaussian evaluates entirely
    // in the tail of its own falloff — 8,000 stars at three percent brightness,
    // and an empty sky.
    //
    // Too small ALSO makes it flicker. The sky drifts about a third of a pixel
    // per frame, and on a 2.4px sprite that moves the peak sample far enough
    // down a steep core to swing the brightest pixel by 246 levels out of 255
    // between consecutive frames — measured, not guessed. Bigger sprites are
    // sampled at more points, so sub-pixel motion averages out instead of
    // strobing.
    gl_PointSize = max(4.0, (2.4 + pow(t, 1.9) * 11.0) * uDpr);

    // Diffraction spikes on the couple of dozen brightest only. On everything
    // they read as a filter; on Sirius and Vega they read as brightness.
    vSpike = smoothstep(1.9, 0.2, aMag);

    // B-V colour index to a tint. Hand-fitted rather than a blackbody curve —
    // at these sizes the difference is invisible and the curve is 30 lines.
    vec3 blue  = vec3(0.63, 0.72, 1.00);
    vec3 white = vec3(0.96, 0.97, 1.00);
    vec3 warm  = vec3(1.00, 0.88, 0.70);
    vec3 red   = vec3(1.00, 0.72, 0.50);
    vec3 tint = mix(blue, white, smoothstep(-0.30, 0.30, aCi));
    tint = mix(tint, warm, smoothstep(0.30, 0.95, aCi));
    tint = mix(tint, red, smoothstep(0.95, 1.70, aCi));
    vTint = tint;

    // Scintillation: slow, shallow, per-star phase. Real stars barely move.
    float ph = aDir.x * 91.3 + aDir.y * 47.7 + aDir.z * 133.1;
    vBright *= 1.0 - uTwinkle * (0.16 + 0.14 * sin(uTime * 1.7 + ph)) * (1.0 - vBright * 0.5);
}`;

const STAR_FRAG = `#version 300 es
precision highp float;

in vec3  vTint;
in float vBright;
in float vSpike;
uniform float uDim;   // 1 at night, 0 by day
out vec4 outColor;

void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float d = length(p);
    if (d > 1.0) discard;

    // A core plus a wider halo — the point-spread that makes a star read as a
    // light source rather than a filled disc.
    //
    // The core's tightness scales with brightness, and that coupling is the
    // fix for the same problem the size floor addresses from the other side: a
    // big bright star has the pixels to spare for a sharp core, a four-pixel
    // one has not and needs to be nearly flat or it disappears into its own
    // falloff.
    //
    // The top of the range is 4.0 rather than 8.0. A core that steep puts the
    // whole of a star's brightness inside half a pixel, so the value of its
    // peak sample depends almost entirely on where between two pixels the
    // centre happens to fall — which changes every frame, and reads as
    // flashing.
    float k = mix(1.5, 3.2, clamp(vBright, 0.0, 1.0));
    float core = exp(-d * d * k);
    float halo = exp(-d * d * 1.7) * 0.22;

    // Four-point diffraction, brightest stars only.
    float sx = pow(max(0.0, 1.0 - abs(p.x) * 7.0), 3.0);
    float sy = pow(max(0.0, 1.0 - abs(p.y) * 7.0), 3.0);
    float spike = (sx + sy) * exp(-d * d * 1.2) * vSpike * 0.5;

    float a = (core + halo + spike) * vBright * uDim;
    outColor = vec4(vTint * a, a);
}`;

const LINE_VERT = `#version 300 es
in vec3 aDir;
in float aCon;   // which constellation this segment belongs to
uniform mat3  uView;
uniform float uFocal;
uniform vec2  uRes;
uniform float uHover; // the constellation under the pointer, or -1
out float vFade;
out float vHi;
void main() {
    vec3 v = uView * aDir;
    vHi = aCon == uHover ? 1.0 : 0.0;
    if (v.z <= 0.05) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        vFade = 0.0;
        return;
    }
    gl_Position = vec4(v.x / v.z * uFocal / (uRes.x / uRes.y), v.y / v.z * uFocal, 0.0, 1.0);
    // Fade toward the edge of the frame so figures do not stop dead at the
    // border of the projection.
    vFade = 1.0 - smoothstep(0.55, 1.0, length(gl_Position.xy));
}`;

const LINE_FRAG = `#version 300 es
precision highp float;
in float vFade;
in float vHi;
uniform float uAlpha;
uniform float uDay;
out vec4 outColor;
void main() {
    // The hovered figure comes up to the stars' own brightness; the rest stay
    // the faint invitation they are. By day the figures stay — drawn in
    // white on the blue, a little stronger, since there are no stars to
    // anchor them — so the sky is still the same sky and the hover still works.
    float a = uAlpha * vFade * mix(0.17 + vHi * 0.5, 0.34 + vHi * 0.5, uDay);
    vec3 c = mix(mix(vec3(0.44, 0.58, 0.86), vec3(0.80, 0.88, 1.0), vHi), vec3(1.0), uDay);
    outColor = vec4(c * a, a);
}`;

/**
 * Screen-space glowing points, projected on the CPU: satellites, meteors, and
 * the traffic along the road. One program, because they are the same thing —
 * a small bright dot with a soft falloff — and three programs that differ only
 * in a colour constant is three places for the falloff to drift apart.
 */
const POINT_VERT = `#version 300 es
in vec2 aPos;
in vec2 aMeta;   // size in device px, brightness
in vec3 aCol;
out float vB;
out vec3  vC;
void main() {
    gl_Position = vec4(aPos, 0.0, 1.0);
    gl_PointSize = aMeta.x;
    vB = aMeta.y;
    vC = aCol;
}`;

const POINT_FRAG = `#version 300 es
precision highp float;
in float vB;
in vec3  vC;
uniform float uDim;
out vec4 outColor;
void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float d = length(p);
    if (d > 1.0) discard;
    // Tight core, wide halo. At two or three pixels the halo is most of what
    // you actually see, and it is what makes a headlight read as a light
    // rather than as a pixel.
    float a = (exp(-d * d * 7.0) + exp(-d * d * 1.6) * 0.35) * vB * uDim;
    outColor = vec4(vC * a, a);
}`;

/**
 * The skyline, and the road at its foot.
 *
 * Screen space, not sky space: this is the horizon, so it must not tumble when
 * the sky rotates. It DOES pan with azimuth — turning your head moves the city
 * past you — which is what keeps the drag from feeling like the world is
 * spinning inside a fixed frame.
 */
const CITY_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
uniform vec2  uRes;
uniform float uTime;
uniform float uPan;
uniform float uHorizon;
uniform float uTwinkle;
/** 1 when a painted skyline is mounted over this pass. */
uniform float uPlate;
out vec4 outColor;

float hash11(float p) {
    p = fract(p * 0.1031);
    p *= p + 33.33;
    p *= p + p;
    return fract(p);
}

float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}

/**
 * Which cell a building actually STARTS in.
 *
 * A fixed grid gives every tower the same width, and a skyline of identical
 * widths reads as a bar chart however much the heights vary. Two merge passes
 * let a building annex its left neighbour, and occasionally that neighbour's
 * neighbour, so widths come out roughly 1:2:3 — which is as close to
 * variable-width geometry as a fragment shader gets, since it has no idea what
 * happened to the left of the pixel it is shading.
 */
float rootCell(float c, float seed) {
    // A cell merges left ONLY IF its left neighbour is itself a root.
    //
    // The two-pass version this replaces was not self-consistent: cell c could
    // resolve to root c-1 while cell c+1 resolved to root c, so one building
    // was evaluated at two different heights depending on which half of it the
    // pixel fell in — a vertical slice through a roof, which is exactly the
    // "triangles etching out of the surface" in the far layer. This form makes
    // runs of at most two, and every pixel in a run agrees on the root.
    bool self = hash11(c + seed + 5.5) < 0.34;
    bool left = hash11(c - 1.0 + seed + 5.5) < 0.34;
    return (self && !left) ? c - 1.0 : c;
}

/** A stretch of about four cells sharing a character: towers, low blocks, park. */
float districtKind(float x, float seed) {
    return hash11(floor(x / 0.26) + seed * 3.1);
}

float roofline(float x, float seed, float cellW, float baseH, out float bf, out float bi) {
    float c = floor(x / cellW);
    float root = rootCell(c, seed);
    bi = root + seed;

    float span = max(1.0, 1.0 + (c - root));
    bf = (x / cellW - root) / span;

    float kind = districtKind(x, seed);
    float r = hash11(bi);

    // The park: one district in six is a tree line, no windows. A skyline with
    // no gap in it reads as wallpaper; the gap is what makes the rest read as
    // buildings.
    if (kind < 0.17) {
        // Three incommensurate sines and nothing else. The first version added
        // hash11(floor(t*0.5)) for variety, which is a STEP function inside
        // an otherwise smooth curve — it jumps discontinuously every couple of
        // units and cut sharp notches into the tree line.
        float t = x * 46.0 + seed;
        float canopy = 0.020 + 0.011 * sin(t) + 0.007 * sin(t * 2.7 + 1.3)
                     + 0.004 * sin(t * 0.61 + 4.7);
        return uHorizon + canopy * (baseH / 0.06);
    }

    float h = baseH * (0.30 + 0.70 * r) * mix(1.0, 0.42, step(0.82, kind));
    h *= mix(1.0, 1.62, step(0.945, hash11(bi + 31.7)));

    float top = uHorizon + h;

    // Setback: a narrower upper storey, the art deco move.
    if (hash11(bi + 12.3) > 0.55) {
        float w = 0.30 + 0.14 * hash11(bi + 4.1);
        if (abs(bf - 0.5) < w) top += h * (0.10 + 0.14 * hash11(bi + 7.7));
    }

    // Roof furniture: a mast, or a water tank.
    float furniture = hash11(bi + 55.1);
    if (furniture > 0.72) {
        float at = 0.30 + 0.40 * hash11(bi + 3.3);
        if (abs(bf - at) < 0.010) top += h * (0.16 + 0.30 * hash11(bi + 9.9));
    } else if (furniture > 0.56) {
        float at = 0.25 + 0.50 * hash11(bi + 8.8);
        if (abs(bf - at) < 0.050) top += h * 0.075;
    }

    return top;
}

void main() {
    float sy = vUv.y * 0.5 + 0.5;
    float sx = vUv.x * 0.5 + 0.5;
    float px = 1.0 / uRes.y;

    // Everything below is sky above this line, and it was being computed
    // anyway: three rooflines, each half a dozen hashes, for every pixel on
    // screen including the two thirds that are empty sky. The ceiling is the
    // horizon plus the tallest possible tower — base height, times the spire
    // multiplier, plus a setback and roof furniture — with a margin.
    if (sy > uHorizon + 0.26) {
        outColor = vec4(0.0);
        return;
    }

    vec3 col = vec3(0.0);
    float alpha = 0.0;

    // With a painted skyline mounted, the drawn one is redundant — but the
    // STREET is not. The plate is a photograph of a skyline and stops at its
    // own bottom edge; the road, its traffic and its markings are the things
    // that move, and no still image can carry them.
    for (int i = 0; i < 3 && uPlate < 0.5; i++) {
        float fi = float(i);
        float depth = 0.35 + fi * 0.32;
        float x = sx + uPan * depth;
        float cellW = 0.070 - fi * 0.016;
        float baseH = 0.042 + fi * 0.034;
        float seed = 3.0 + fi * 17.0;

        float bf, bi;
        float top = roofline(x, seed, cellW, baseH, bf, bi);
        float m = smoothstep(top + px, top - px, sy);
        if (m <= 0.001) continue;

        bool park = districtKind(x, seed) < 0.17;

        // EVERY layer is darker than the sky behind it. The first cut ran the
        // far layer at 0.10 luminance against a sky of about 0.04, on the
        // reasoning that haze lifts distant objects — true in daylight, wrong
        // here. Pale masses behind a dark skyline do not read as distance, they
        // read as MOUNTAINS, and that is exactly what came back. A night city
        // is a silhouette; only its windows are bright.
        vec3 ink = mix(vec3(0.046, 0.046, 0.076), vec3(0.008, 0.008, 0.020), fi / 2.0);
        ink *= 0.84 + 0.32 * hash11(bi + fi * 7.0);
        if (park) ink *= 0.62;

        vec3 lit = vec3(0.0);
        float below = top - sy;

        if (!park) {
            // Windows keyed to the BUILDING and measured down from its own
            // roof, so a column of lights starts a fixed distance below its
            // roofline and stays inside its walls.
            float lived = step(0.30, hash11(bi + fi * 13.0 + 71.3));
            float cols = 3.0 + fi + floor(hash11(bi + 2.2) * 3.0);
            vec2 wq = vec2(bf * cols, below * (58.0 + fi * 28.0));
            vec2 wc = floor(wq);
            vec2 wf = fract(wq);
            float on = step(0.78, hash21(wc + bi * 3.7 + fi * 29.0)) * lived;
            float shape = step(0.24, wf.x) * step(wf.x, 0.62) * step(0.28, wf.y) * step(wf.y, 0.64);
            float breathe = 1.0 - uTwinkle * 0.5 * (0.5 + 0.5 * sin(uTime * 0.9 + hash21(wc + bi) * 51.0));
            float fade = 1.0 - smoothstep(0.03, 0.22, below);
            lit += vec3(1.00, 0.76, 0.38) * on * shape * breathe * fade * step(0.008, below);
        }

        col = mix(col, ink + lit * (0.30 + fi * 0.32), m);
        alpha = mix(alpha, 1.0, m);
    }

    // ---- the street -----------------------------------------------------
    // Cars were points floating in the dark below the buildings, which is what
    // they looked like. A vehicle needs a road under it before it reads as a
    // vehicle, so the road is drawn here — surface, kerb, lamp posts and the
    // pools of light they throw — and the headlights are added over it in the
    // point pass afterwards.
    float roadTop = uHorizon * 0.88;
    float roadBottom = 0.044;
    float onRoad = smoothstep(roadTop + px, roadTop - px, sy) * smoothstep(roadBottom - px, roadBottom + px, sy);

    if (onRoad > 0.001) {
        float across = (sy - roadBottom) / (roadTop - roadBottom);
        vec3 tarmac = mix(vec3(0.022, 0.020, 0.027), vec3(0.055, 0.048, 0.046), across);
        col = mix(col, tarmac, onRoad);
        alpha = mix(alpha, 1.0, onRoad);

        float lane = smoothstep(0.012, 0.0, abs(across - 0.5))
                   * step(0.55, fract((sx + uPan * 0.99) * 46.0));
        col += vec3(0.34, 0.31, 0.24) * lane * 0.55;
    }

    // Pavement between the kerb and the building line, a shade up from the
    // tarmac. Two surfaces at different values is the cheapest depth there is;
    // one flat band is what "the road looks 2D" means.
    float walkTop = roadTop + 0.024;
    float onWalk = smoothstep(walkTop + px, walkTop - px, sy) * smoothstep(roadTop - px, roadTop + px, sy);
    if (onWalk > 0.001) {
        vec3 slab = vec3(0.042, 0.040, 0.046);
        // Paving joints, so it is a surface rather than a fill.
        slab *= 1.0 - 0.28 * smoothstep(0.02, 0.0, abs(fract((sx + uPan * 0.99) * 58.0) - 0.5));
        col = mix(col, slab, onWalk);
        alpha = mix(alpha, 1.0, onWalk);
    }

    // Kerb: one bright hairline is what separates a road from a dark band.
    col += vec3(0.17, 0.16, 0.17) * smoothstep(0.0022, 0.0, abs(sy - roadTop));

    // ---- street lighting --------------------------------------------------
    // The POST is deliberately not drawn. A dark column silhouetted against
    // dark buildings is invisible — it was in the first cut, at exactly the
    // value of the towers behind it — and a real streetlight is legible at
    // night because of the light it throws, never because of its pole.
    //
    // So: a hot head, a soft cone through the air, and a pool on the tarmac.
    // The pool is the one that sells it; without something lit ON the ground
    // the lamps float and so does everything near them.
    float lx = (sx + uPan * 0.99) * 6.0;
    float lamp = abs(fract(lx) - 0.5) * 2.0;   // 0 at the lamp, 1 between them
    float headY = roadTop + 0.030;

    // The heads sit above the road, which is behind the painted plate's lower
    // edge — so they would be hidden by it anyway. The plate carries its own
    // light; what the street still needs from us is the pool on the ground.
    float head = smoothstep(0.10, 0.0, lamp) * smoothstep(0.010, 0.0, abs(sy - headY));
    col += vec3(1.0, 0.84, 0.52) * head * 1.7 * (1.0 - uPlate);

    // Cone: widening downward from the head, fading as it falls.
    float t = clamp((headY - sy) / 0.085, 0.0, 1.0);
    float cone = smoothstep(0.16 + t * 0.42, 0.0, lamp) * (1.0 - t * 0.75) * step(0.02, t);
    col += vec3(1.0, 0.80, 0.46) * cone * 0.22 * (1.0 - uPlate);

    // Pool: an ellipse of lit tarmac under each lamp.
    float pool = smoothstep(0.55, 0.0, lamp)
               * smoothstep(0.055, 0.0, abs(sy - (roadBottom + (roadTop - roadBottom) * 0.62)));
    col += vec3(1.0, 0.78, 0.44) * pool * 0.26 * onRoad;

    // Wet reflection: the lamp smeared down the tarmac toward the viewer, broken
    // up so it reads as a wet surface rather than a painted stripe. This is the
    // other half of the answer to a flat road — a surface that returns light is
    // a surface, and one that only receives it is a plane.
    float down = clamp((roadTop - sy) / (roadTop - roadBottom), 0.0, 1.0);
    float smear = smoothstep(0.13, 0.0, lamp) * (1.0 - down * 0.55) * onRoad;
    smear *= 0.55 + 0.45 * sin(sy * 420.0 + hash11(floor(lx)) * 30.0);
    col += vec3(1.0, 0.76, 0.42) * smear * 0.16;

    outColor = vec4(col, alpha);
}`;


/* ------------------------------------------------------------------- bloom
 *
 * The single biggest thing missing from a browser scene made of flat fills:
 * light that only exists inside its own pixels does not read as light. Real
 * cameras and real eyes both bleed brightness into the surroundings, and it is
 * that bleed — not the brightness — that the viewer reads as luminous.
 *
 * Three cheap passes at quarter resolution: keep only what is bright, blur it
 * twice (separable, so two 9-taps rather than one 81-tap), add it back. It
 * costs about 0.3 of a full-screen pass and it lifts every light source in the
 * scene at once — stars, windows, headlights, the lamp cones — which is why it
 * is worth more than any of them individually.
 */

const POST_VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
    vUv = aPos * 0.5 + 0.5;
    gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const BRIGHT_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform float uThreshold;
out vec4 outColor;
void main() {
    vec3 c = texture(uTex, vUv).rgb;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    // A soft knee rather than a hard cut: a hard threshold makes the bloom
    // pop in and out as a light crosses it, which is far more noticeable than
    // the bloom itself.
    float k = smoothstep(uThreshold, uThreshold + 0.22, l);
    outColor = vec4(c * k, 1.0);
}`;

const BLUR_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uStep;   // one texel along the axis being blurred
out vec4 outColor;
void main() {
    // Nine taps, Gaussian. Separable, so this runs twice rather than squaring.
    float w[5];
    w[0] = 0.2270; w[1] = 0.1946; w[2] = 0.1216; w[3] = 0.0540; w[4] = 0.0162;
    vec3 c = texture(uTex, vUv).rgb * w[0];
    for (int i = 1; i < 5; i++) {
        vec2 o = uStep * float(i);
        c += texture(uTex, vUv + o).rgb * w[i];
        c += texture(uTex, vUv - o).rgb * w[i];
    }
    outColor = vec4(c, 1.0);
}`;

const COMPOSITE_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform float uStrength;
out vec4 outColor;
void main() {
    vec3 scene = texture(uScene, vUv).rgb;
    vec3 bloom = texture(uBloom, vUv).rgb;
    vec3 c = scene + bloom * uStrength;
    // A filmic shoulder, so the added light rolls off instead of clipping to
    // flat white where two glows overlap.
    c = c / (c + 0.85) * 1.18;
    outColor = vec4(c, 1.0);
}`;


/**
 * A PAINTED STRIP, WRAPPED ON A CYLINDER.
 *
 * One texture width spans `uArc` radians of yaw, so the strip scrolls past as
 * the sky turns and does it at its own rate — that differential is the parallax
 * and it is the whole reason painted art is worth mounting at all.
 *
 * Wrapped MIRRORED_REPEAT, so the art is reflected at its own edges and the
 * join is exact by construction. That removes the one demand a generator cannot
 * satisfy — a tileable panorama — at the price of a mirrored city if you spin
 * far enough, which is why the drag is soft-limited rather than free.
 *
 * `uBand` is (bottom, height) in screen fractions from the bottom edge. The
 * height is computed on the CPU from the art's own aspect and the arc, so the
 * strip is never stretched: widen the arc and it gets smaller, exactly as
 * moving a real backdrop would.
 */
const PANO_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
uniform sampler2D uTex;
uniform float uOffset;   // pan, already divided by the arc
uniform float uScale;    // texture widths across the screen
uniform vec2  uBand;     // (bottom, height) as fractions of screen height
uniform float uDim;
out vec4 outColor;

void main() {
    float sx = vUv.x * 0.5 + 0.5;
    float sy = vUv.y * 0.5 + 0.5;

    float v = (sy - uBand.x) / uBand.y;
    // Nothing above the strip and nothing below it. The sky owns everything
    // this does not cover, which is the constraint the art is cut to.
    if (v < 0.0 || v > 1.0) discard;

    float u = (sx - 0.5) * uScale + uOffset + 0.5;

    // v is measured up from the bottom; texture rows run down from the top.
    vec4 c = texture(uTex, vec2(u, 1.0 - v));
    outColor = vec4(c.rgb * uDim, c.a);
}`;

/* ---------------------------------------------------------------------- utils */

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        console.error(gl.getShaderInfoLog(sh));
        gl.deleteShader(sh);
        return null;
    }
    return sh;
}

function link(gl: WebGL2RenderingContext, vs: string, fs: string): WebGLProgram | null {
    const v = compile(gl, gl.VERTEX_SHADER, vs);
    const f = compile(gl, gl.FRAGMENT_SHADER, fs);
    if (!v || !f) return null;
    const p = gl.createProgram();
    // `createProgram(): WebGLProgram` in the DOM typings — non-nullable, so
    // the rule calls this dead. It is not: every WebGL `create*` returns null
    // on a lost context, and this renderer loses its context deliberately.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    if (!p) return null;
    gl.attachShader(p, v);
    gl.attachShader(p, f);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        console.error(gl.getProgramInfoLog(p));
        return null;
    }
    return p;
}

const unpackRa = (u: number): number => (u / 65535) * Math.PI * 2;
const unpackDec = (i: number): number => (i / 32767) * (Math.PI / 2);

/* --------------------------------------------------------------------- engine */

export async function startStarField(
    canvas: HTMLCanvasElement,
    opts: StarFieldOptions,
): Promise<StarFieldHandle | null> {
    const base = opts.base ?? '/sky';

    const gl = canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        powerPreference: 'low-power',
        preserveDrawingBuffer: false,
        // NO GPU, NO SHADER SKY. With no usable GPU (none at all, a
        // blocklisted driver, a VM, a remote desktop, headless Chromium in
        // CI) the browser falls back to SwiftShader, which runs every draw on
        // the CPU. Measured on tt-marketing's landing page, 2026-11-13: the
        // two sky canvases at 60 fps held the main thread for seconds at a
        // time (a no-op script took 3.6 s), so scrolling, reveals and input
        // stalled for the visitor. The browser calls that a major performance
        // caveat; asking it to fail on one gets a null context, and the
        // component shows the SVG sky, which is complete on its own.
        failIfMajorPerformanceCaveat: true,
    });
    if (!gl) return null;

    // Both files or neither. A sky with stars and no figures is fine; a sky
    // with neither is the procedural field we are replacing, and the caller
    // still has the SVG fallback for that.
    let starBuf: ArrayBuffer;
    let consBuf: ArrayBuffer;
    try {
        const [a, b] = await Promise.all([
            fetch(`${base}/stars.bin`).then(r => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))),
            fetch(`${base}/constellations.bin`).then(r => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))),
        ]);
        starBuf = a;
        consBuf = b;
    } catch {
        return null;
    }

    /* ---- decode stars ---- */
    const sv = new DataView(starBuf);
    const starCount = sv.getUint32(4, true);
    const dirs = new Float32Array(starCount * 3);
    const mags = new Float32Array(starCount);
    const cis = new Float32Array(starCount);
    for (let i = 0; i < starCount; i++) {
        const o = 8 + i * 8;
        const [x, y, z] = toVec(unpackRa(sv.getUint16(o, true)), unpackDec(sv.getInt16(o + 2, true)));
        dirs[i * 3] = x;
        dirs[i * 3 + 1] = y;
        dirs[i * 3 + 2] = z;
        mags[i] = sv.getInt16(o + 4, true) / 100;
        cis[i] = sv.getInt8(o + 6) / 50;
    }

    /* ---- decode constellation figures into GL_LINES pairs ---- */
    // 'CON2' carries a three-letter abbreviation per polyline; the older
    // 'CONS' does not, and still draws — it just has nothing to say on hover.
    const cv = new DataView(consBuf);
    const tagged = cv.getUint32(0, true) === 0x324e4f43;
    const polyCount = cv.getUint32(4, true);
    const lineDirs: number[] = [];
    /** Per line VERTEX: index into `conAbbrs`. */
    const lineCon: number[] = [];
    const conAbbrs: string[] = [];
    let o = 8;
    for (let p = 0; p < polyCount; p++) {
        let con = -1;
        if (tagged) {
            const abbr = String.fromCharCode(cv.getUint8(o), cv.getUint8(o + 1), cv.getUint8(o + 2)).trim();
            o += 3;
            con = conAbbrs.indexOf(abbr);
            if (con < 0) con = conAbbrs.push(abbr) - 1;
        }
        const n = cv.getUint16(o, true);
        o += 2;
        const pts: [number, number, number][] = [];
        for (let k = 0; k < n; k++) {
            pts.push(toVec(unpackRa(cv.getUint16(o, true)), unpackDec(cv.getInt16(o + 2, true))));
            o += 4;
        }
        for (let k = 0; k + 1 < pts.length; k++) {
            lineDirs.push(...pts[k], ...pts[k + 1]);
            lineCon.push(con, con);
        }
    }
    const lineArray = new Float32Array(lineDirs);
    const lineConArray = new Float32Array(lineCon);

    /* ---- programs ---- */
    const skyProg = link(gl, SKY_VERT, SKY_FRAG);
    const starProg = link(gl, STAR_VERT, STAR_FRAG);
    const lineProg = link(gl, LINE_VERT, LINE_FRAG);
    const pointProg = link(gl, POINT_VERT, POINT_FRAG);
    const cityProg = link(gl, SKY_VERT, CITY_FRAG);
    const panoProg = PANORAMA.length ? link(gl, SKY_VERT, PANO_FRAG) : null;
    const mwProg = link(gl, POST_VERT, MW_FRAG);
    const brightProg = link(gl, POST_VERT, BRIGHT_FRAG);
    const blurProg = link(gl, POST_VERT, BLUR_FRAG);
    const compProg = link(gl, POST_VERT, COMPOSITE_FRAG);
    if (!skyProg || !starProg || !lineProg || !pointProg || !cityProg || !mwProg) return null;
    // Bloom is an enhancement, not a requirement: if any of its programs fail
    // to build the scene still draws, just flatter.
    const bloomOk = !!(brightProg && blurProg && compProg);

    /* ---- buffers ---- */
    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    const mk = (data: ArrayBufferView): WebGLBuffer => {
        const b = gl.createBuffer()!;
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        return b;
    };
    const dirBuf = mk(dirs);
    const magBuf = mk(mags);
    const ciBuf = mk(cis);
    const lineBuf = mk(lineArray);
    const lineConBuf = mk(lineConArray);

    // 7 transits (5 satellites, 2 meteors) plus 34 vehicles, drawn as one
    // batch because they are the same primitive and a second draw call for
    // forty points is a second draw call for forty points.
    const TRANSITS = 7;
    /** Vehicles. Each draws TWO points — headlight and tail light. */
    const CARS = opts.drawGround === false ? 0 : 24;
    const POINTS = TRANSITS + CARS * 2;
    const ptPos = new Float32Array(POINTS * 2);
    const ptMeta = new Float32Array(POINTS * 2);
    const ptCol = new Float32Array(POINTS * 3);
    const ptPosBuf = gl.createBuffer()!;
    const ptMetaBuf = gl.createBuffer()!;
    const ptColBuf = gl.createBuffer()!;

    /**
     * Two lanes of traffic along the foot of the skyline.
     *
     * Seeded once so each vehicle keeps its own speed and spacing for the life
     * of the page. Warm white heading right, red heading left, and the far lane
     * sits higher, smaller and dimmer — one lane of identical dots reads as a
     * progress bar, two lanes at different depths read as a road.
     */
    const cars = Array.from({ length: CARS }, (_, i) => {
        const rand = Math.sin(i * 12.9898) * 43758.5453;
        const r = rand - Math.floor(rand);
        const r2 = ((rand * 7.13) % 1 + 1) % 1;
        const far = i % 2 === 0;
        return {
            far,
            // THE LANE DECIDES THE DIRECTION. Previously direction was its own
            // coin flip, so both lanes carried traffic both ways and vehicles
            // drove straight through each other. Right-hand traffic seen from
            // the near kerb: the near lane runs left to right, the far lane
            // runs right to left.
            east: !far,
            // Slow. A car crossing the frame in 40-90 seconds is scenery; one
            // crossing in five is a screensaver.
            speed: (far ? 0.012 : 0.018) * (0.75 + r * 0.5),
            phase: r2,
            y: far ? 0.088 : 0.060,
        };
    });

    /* ---- render targets ----
     *
     * Half-float where the driver allows it. Additive stars and overlapping
     * glows routinely exceed 1.0, and on an 8-bit target they clamp there —
     * which throws away exactly the headroom the bright pass exists to find,
     * and leaves the brightest star blooming no more than a lit window. */
    const floatOk = !!gl.getExtension('EXT_color_buffer_float');
    const internal = floatOk ? gl.RGBA16F : gl.RGBA8;
    const texType = floatOk ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;

    interface Target {
        fb: WebGLFramebuffer;
        tex: WebGLTexture;
        w: number;
        h: number;
    }

    const makeTarget = (): Target => {
        const tex = gl.createTexture()!;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const fb = gl.createFramebuffer()!;
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return { fb, tex, w: 0, h: 0 };
    };

    const sizeTarget = (t: Target, w: number, h: number): void => {
        if (t.w === w && t.h === h) return;
        t.w = w;
        t.h = h;
        gl.bindTexture(gl.TEXTURE_2D, t.tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, gl.RGBA, texType, null);
    };

    const scene = makeTarget();
    const bloomA = makeTarget();
    const bloomB = makeTarget();

    /**
     * The galaxy, rendered once into an equirectangular map.
     *
     * 2048x1024 is about 0.18 degrees per texel — finer than the band's own
     * structure, and the fetch is linear-filtered, so nothing about the result
     * is coarser than the per-pixel version it replaces. It costs one pass at
     * startup instead of a hundred and sixty hashes per pixel per frame.
     *
     * REPEAT on S: right ascension wraps, and CLAMP would put a seam down the
     * sky at RA zero.
     */
    const milkyWay = makeTarget();
    sizeTarget(milkyWay, 2048, 1024);
    gl.bindTexture(gl.TEXTURE_2D, milkyWay.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, milkyWay.fb);
    gl.viewport(0, 0, 2048, 1024);
    gl.useProgram(mwProg);
    {
        const loc = gl.getAttribLocation(mwProg, 'aPos');
        gl.bindBuffer(gl.ARRAY_BUFFER, quad);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    }
    gl.uniform3f(gl.getUniformLocation(mwProg, 'uNgp'), ...toVec(NGP_RA, NGP_DEC));
    gl.uniform3f(gl.getUniformLocation(mwProg, 'uGc'), ...toVec(GC_RA, GC_DEC));
    gl.disable(gl.BLEND);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    /* ---- uniforms ---- */
    const U = (p: WebGLProgram, n: string): WebGLUniformLocation | null =>
        gl.getUniformLocation(p, n);

    const uSky = {
        res: U(skyProg, 'uRes'), time: U(skyProg, 'uTime'), focal: U(skyProg, 'uFocal'),
        viewInv: U(skyProg, 'uViewInv'), horizon: U(skyProg, 'uHorizon'),
        glow: U(skyProg, 'uGlow'), mw: U(skyProg, 'uMilkyWay'), day: U(skyProg, 'uDay'),
    };
    const uStar = {
        view: U(starProg, 'uView'), focal: U(starProg, 'uFocal'), res: U(starProg, 'uRes'),
        dpr: U(starProg, 'uDpr'), time: U(starProg, 'uTime'), twinkle: U(starProg, 'uTwinkle'),
        dim: U(starProg, 'uDim'),
    };
    const uLine = {
        view: U(lineProg, 'uView'), focal: U(lineProg, 'uFocal'),
        res: U(lineProg, 'uRes'), alpha: U(lineProg, 'uAlpha'), hover: U(lineProg, 'uHover'),
        day: U(lineProg, 'uDay'),
    };
    const uCity = {
        res: U(cityProg, 'uRes'), time: U(cityProg, 'uTime'), pan: U(cityProg, 'uPan'),
        horizon: U(cityProg, 'uHorizon'), twinkle: U(cityProg, 'uTwinkle'),
        plate: U(cityProg, 'uPlate'),
    };

    const uPano = panoProg
        ? {
              tex: U(panoProg, 'uTex'),
              offset: U(panoProg, 'uOffset'),
              scale: U(panoProg, 'uScale'),
              band: U(panoProg, 'uBand'),
              dim: U(panoProg, 'uDim'),
          }
        : null;

    /**
     * One loaded strip. `tex` is null until the image decodes, and a strip that
     * fails to load simply never draws — the sky behind it is a complete
     * picture on its own, which is the same contract the SVG base layer has.
     */
    interface LoadedStrip {
        spec: PanoramaStrip;
        tex: WebGLTexture | null;
        lights: WebGLTexture | null;
        /** Art aspect, height over width. Drives the drawn band height. */
        ratio: number;
    }

    const strips: LoadedStrip[] = PANORAMA.map(spec => ({
        spec,
        tex: null,
        lights: null,
        ratio: 0.25,
    }));

    const loadTexture = (src: string): Promise<{ tex: WebGLTexture; ratio: number } | null> =>
        new Promise(resolve => {
            const img = new Image();
            img.decoding = 'async';
            img.onload = () => {
                const tex = gl.createTexture();
                // Same DOM-typing divergence as `createProgram` above: declared
                // non-nullable, null in practice once the context is gone.
                // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
                if (!tex) {
                    resolve(null);
                    return;
                }
                gl.bindTexture(gl.TEXTURE_2D, tex);
                // Mirrored horizontally so the panorama closes on itself with
                // no seam, whatever the art does at its edges. Clamped
                // vertically because a strip has a top and a bottom.
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
                gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
                resolve({ tex, ratio: img.naturalHeight / img.naturalWidth });
            };
            img.onerror = () => resolve(null);
            img.src = src;
        });

    // Not awaited: the sky is already a complete picture and a strip arriving a
    // beat late is a strip fading in, not a broken frame.
    for (const strip of strips) {
        void loadTexture(strip.spec.src).then(r => {
            if (!r) return;
            strip.tex = r.tex;
            strip.ratio = r.ratio;
        });
        if (strip.spec.lights) {
            void loadTexture(strip.spec.lights).then(r => {
                if (r) strip.lights = r.tex;
            });
        }
    }

    /**
     * Transits live in the SKY, not on the screen.
     *
     * They were screen-space points, which meant a satellite kept crossing
     * left-to-right no matter which way the camera turned — it never left the
     * frame, because it was never in the sky to begin with. Each one now rides
     * a great circle: two orthonormal vectors and an angle, projected through
     * the same view matrix the stars use, so it rotates out of view exactly
     * like everything else up there.
     */
    const transits = Array.from({ length: TRANSITS }, (_, i) => {
        const r = (n: number): number => {
            const v = Math.sin((i + 1) * n) * 43758.5453;
            return v - Math.floor(v);
        };
        // A random axis, and a start vector perpendicular to it.
        const ax = r(12.9898) * 2 - 1;
        const ay = r(78.233) * 2 - 1;
        const az = r(37.719) * 2 - 1;
        const al = Math.hypot(ax, ay, az) || 1;
        const axis: [number, number, number] = [ax / al, ay / al, az / al];
        // Gram-Schmidt against an arbitrary vector to get the orbital plane.
        const tmp: [number, number, number] = Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
        const bx = axis[1] * tmp[2] - axis[2] * tmp[1];
        const by = axis[2] * tmp[0] - axis[0] * tmp[2];
        const bz = axis[0] * tmp[1] - axis[1] * tmp[0];
        const bl = Math.hypot(bx, by, bz) || 1;
        const u: [number, number, number] = [bx / bl, by / bl, bz / bl];
        const v: [number, number, number] = [
            axis[1] * u[2] - axis[2] * u[1],
            axis[2] * u[0] - axis[0] * u[2],
            axis[0] * u[1] - axis[1] * u[0],
        ];
        const meteor = i >= TRANSITS - 2;
        return {
            u,
            v,
            meteor,
            // Radians per second. A satellite crosses a 64-degree field in a
            // couple of minutes; a meteor crosses in a fraction of a second.
            rate: meteor ? 2.2 : 0.010 + r(5.13) * 0.008,
            period: meteor ? 26 + i * 9 : 0,
            phase: r(91.7),
        };
    });

    /* ---- camera ---- */
    const FOCAL = 1 / Math.tan(32 * DEG); // ~64 degrees vertical
    // Screen y, 0 bottom .. 1 top. The city occupies everything below its
    // rooflines, so this plus the tallest tower is what the hero's CTA has to
    // clear — at 0.30 the skyline reached 55% of the way up the frame and put
    // the button inside a window grid.
    const HORIZON = 0.12;
    const PITCH_MIN = -0.05;
    const PITCH_MAX = 0.75;

    // The look direction works out at RA = 90deg - yaw, declination = pitch.
    // This opens on RA ~295deg / Dec +25deg — Cygnus and Lyra, with the summer
    // Milky Way running diagonally across the frame and Vega and Deneb in it.
    // The default view is the only one most visitors will ever see, so it is
    // worth pointing somewhere.
    let yaw = 2.70;
    let pitch = 0.44;
    let velYaw = 0;
    let velPitch = 0;
    const view = new Float32Array(9);
    const viewInv = new Float32Array(9);

    function buildView(): void {
        const cy = Math.cos(yaw), sy = Math.sin(yaw);
        const cp = Math.cos(pitch), sp = Math.sin(pitch);
        // Rx(-pitch) * Ry(yaw). The NEGATIVE pitch is deliberate: with the
        // positive form the camera's look direction comes out at declination
        // -pitch, so the clamp that stops you dropping below the horizon
        // instead stopped you leaving the southern sky, and the default view
        // landed in Cetus — one of the emptiest fields there is.
        const m = [
            cy, 0, -sy,
            -sp * sy, cp, -sp * cy,
            cp * sy, sp, cp * cy,
        ];
        // Row-major above; transpose into the column-major uniform, which for
        // a rotation is also its inverse.
        view[0] = m[0]; view[1] = m[3]; view[2] = m[6];
        view[3] = m[1]; view[4] = m[4]; view[5] = m[7];
        view[6] = m[2]; view[7] = m[5]; view[8] = m[8];
        // Inverse of a rotation is its transpose — the original row-major.
        viewInv[0] = m[0]; viewInv[1] = m[1]; viewInv[2] = m[2];
        viewInv[3] = m[3]; viewInv[4] = m[4]; viewInv[5] = m[5];
        viewInv[6] = m[6]; viewInv[7] = m[7]; viewInv[8] = m[8];
    }

    /** Where a drag may start on this mount. */
    const dragZone = opts.dragSelector ?? DEFAULT_DRAG_SELECTOR;
    /** The generic list plus whatever chrome the consumer named. */
    const noDragZone = [INTERACTIVE_SELECTOR, ...(opts.nonDraggable ?? [])].join(', ');

    /** Anything with its own click behaviour keeps it. */
    const isInteractive = (t: EventTarget | null): boolean => t instanceof Element && !!t.closest(noDragZone);

    /* ---- hover: which figure is under the pointer ---- */
    /** The hovered constellation (index into conAbbrs), or -1. Read by the draw. */
    let hoverCon = -1;
    /** The figures' current alpha, so a hover is only reported when they show. */
    let figuresNow = 0;

    /**
     * The same projection the line shader does, on the CPU, for every segment:
     * a few hundred multiplies, cheaper than reading a pixel back. Returns the
     * constellation whose figure passes within `radius` CSS pixels of the
     * point, nearest first, or -1.
     */
    const hitTest = (px: number, py: number, radius: number): number => {
        const cw = canvas.clientWidth;
        const ch = canvas.clientHeight;
        if (!cw || !ch) return -1;
        const aspect = cw / ch;
        const project = (i: number, out: Float32Array): boolean => {
            const d0 = lineArray[i], d1 = lineArray[i + 1], d2 = lineArray[i + 2];
            const vx = view[0] * d0 + view[3] * d1 + view[6] * d2;
            const vy = view[1] * d0 + view[4] * d1 + view[7] * d2;
            const vz = view[2] * d0 + view[5] * d1 + view[8] * d2;
            if (vz <= 0.05) return false;
            out[0] = ((vx / vz) * FOCAL / aspect * 0.5 + 0.5) * cw;
            out[1] = (0.5 - (vy / vz) * FOCAL * 0.5) * ch;
            return true;
        };
        const a = new Float32Array(2);
        const b = new Float32Array(2);
        let best = radius * radius;
        let hit = -1;
        for (let i = 0; i + 5 < lineArray.length; i += 6) {
            if (!project(i, a) || !project(i + 3, b)) continue;
            const ex = b[0] - a[0], ey = b[1] - a[1];
            const len2 = ex * ex + ey * ey || 1;
            const t = Math.max(0, Math.min(1, ((px - a[0]) * ex + (py - a[1]) * ey) / len2));
            const dx = px - (a[0] + ex * t), dy = py - (a[1] + ey * t);
            const d2 = dx * dx + dy * dy;
            if (d2 < best) {
                best = d2;
                hit = lineConArray[i / 3];
            }
        }
        return hit;
    };

    const setHover = (con: number, x: number, y: number): void => {
        const changed = con !== hoverCon;
        hoverCon = con;
        if (con >= 0) opts.onHover?.({ abbr: conAbbrs[con], x, y });
        else if (changed) opts.onHover?.(null);
    };

    const onHoverMove = (e: PointerEvent): void => {
        if (!opts.onHover || !conAbbrs.length) return;
        if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
        // Same zone as the drag, for the same reason: over the copy further
        // down the page the sky is not what the pointer is on.
        const inZone = e.target instanceof Element && !!e.target.closest(dragZone) && !isInteractive(e.target);
        if (dragging || !inZone || figuresNow < 0.25) {
            if (hoverCon >= 0) setHover(-1, 0, 0);
            return;
        }
        // Every event, no throttle: a few hundred segment projections is
        // nothing, and a tooltip that moves at 25Hz on a 120Hz pointer is
        // the stutter the owner saw.
        const r = canvas.getBoundingClientRect();
        setHover(hitTest(e.clientX - r.left, e.clientY - r.top, 14), e.clientX, e.clientY);
    };
    const onHoverLeave = (): void => {
        if (hoverCon >= 0) setHover(-1, 0, 0);
    };

    /* ---- drag ---- */
    /**
     * How much of `yaw` is ambient drift rather than the visitor's own drag.
     *
     * The sky is allowed to drift; the ground is not. See `onFrame`.
     */
    let driftYaw = 0;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let idle = 0;

    const onDown = (e: PointerEvent): void => {
        if (e.button !== 0 || isInteractive(e.target)) return;

        // MOUSE AND PEN ONLY, decided from the event rather than from
        // `matchMedia('(pointer: fine)')`.
        //
        // That media query reports the PRIMARY pointing device, so a
        // touchscreen laptop with a mouse plugged in can report `coarse` and
        // silently turn the best thing on this page off — the sky still
        // renders, the drag simply never arms, and there is nothing to see in
        // the console. The pointer type of the actual gesture is ground truth
        // and cannot be wrong about the device in your hand.
        //
        // Touch is still excluded, and for the original reason: a vertical
        // drag here would have to be taken away from the page scroll, which is
        // the scroll-jacking this page removed on purpose.
        if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
        // ONLY FROM THE HERO. The surface is the whole app, because the
        // listener has to sit above every content band — but a drag that
        // starts over the pricing copy is someone selecting a sentence, and
        // the scroll-offset guard this replaces let it turn the sky for the
        // first screen of every section. The hero marks itself with
        // `data-sky-drag`; nothing else does, so nothing else drags.
        if (!(e.target instanceof Element) || !e.target.closest(dragZone)) return;

        // Stops the browser starting a selection from this point; `user-select`
        // below stops one that a fast drag beats us to.
        e.preventDefault();
        dragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        idle = 0;
        surface.setPointerCapture(e.pointerId);
        surface.style.cursor = 'grabbing';
        document.body.style.userSelect = 'none';
    };
    const onMove = (e: PointerEvent): void => {
        if (!dragging) return;
        const k = 0.0022;
        velYaw = -(e.clientX - lastX) * k;
        velPitch = (e.clientY - lastY) * k;
        yaw += velYaw;
        pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, pitch + velPitch));
        lastX = e.clientX;
        lastY = e.clientY;
        idle = 0;
    };
    const onUp = (e: PointerEvent): void => {
        if (!dragging) return;
        dragging = false;
        surface.releasePointerCapture(e.pointerId);
        surface.style.cursor = '';
        document.body.style.userSelect = '';
    };

    const surface = opts.surface ?? canvas;
    if (opts.interactive) {
        surface.addEventListener('pointerdown', onDown);
        surface.addEventListener('pointermove', onMove);
        surface.addEventListener('pointerup', onUp);
        surface.addEventListener('pointercancel', onUp);
        surface.addEventListener('pointermove', onHoverMove);
        surface.addEventListener('pointerleave', onHoverLeave);
    }

    /* ---- loop ---- */
    // The device's own ratio, brought down only as far as the pixel budget
    // needs — see render-budget.ts for why the old flat 1.5 cap was a blur on
    // phones. Recomputed in resize(), since it depends on the canvas size.
    let dpr = 1;
    // Day/night as a crossfade: the target flips at once, the mix follows
    // over about a second, so a theme toggle is a dawn and not a cut.
    let dayTarget = opts.day ? 1 : 0;
    let dayMix = dayTarget;
    const frameMs = 1000 / (opts.maxFps ?? DEFAULT_MAX_FPS);
    const minFrameMs = frameMs - 1.5;
    let raf = 0;
    let running = true;
    const start = performance.now();
    let last = start;

    /**
     * Adaptive quality, because the hardware is unknowable from here.
     *
     * This scene is heavy in ways that depend entirely on the GPU it lands on,
     * and there is no way to test that from a build machine — the headless
     * browser this was profiled in turned out to be running SwiftShader, whose
     * numbers say nothing at all about a real device. So rather than guess at a
     * fixed budget, watch the frames and give something up when they are slow.
     *
     *   2  everything
     *   1  no bloom      — the most expensive pass and the least structural
     *   0  no bloom, and the whole scene at 65% resolution
     *
     * It only ever steps DOWN. A page that oscillates between quality levels is
     * worse than one that settles on the lower, and the flicker of bloom
     * arriving and leaving would be far more noticeable than its absence.
     */
    let quality = 2;
    let accMs = 0;
    let accFrames = 0;

    const resize = (): void => {
        const rs = quality === 0 ? 0.65 : 1;
        dpr = pickDpr(canvas.clientWidth, canvas.clientHeight, opts.pixelBudget);
        const w = Math.max(1, Math.round(canvas.clientWidth * dpr * rs));
        const h = Math.max(1, Math.round(canvas.clientHeight * dpr * rs));
        if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
            gl.viewport(0, 0, w, h);
        }
    };

    /**
     * Attribute and uniform locations, looked up ONCE.
     *
     * `getAttribLocation` and `getUniformLocation` are synchronous queries into
     * the driver, and calling them inside the frame loop is the classic WebGL
     * performance trap: this loop was making about twenty of them per frame,
     * which is twenty pipeline stalls for values that cannot change after the
     * program is linked. It showed up as time that barely moved between 1x and
     * 3x device pixel ratio — the tell for a cost that is not fill.
     */
    const attribCache = new Map<string, number>();
    const uniCache = new Map<string, WebGLUniformLocation | null>();
    let progId = 0;
    const progIds = new WeakMap<WebGLProgram, number>();
    const idOf = (p: WebGLProgram): number => {
        let id = progIds.get(p);
        if (id === undefined) {
            id = ++progId;
            progIds.set(p, id);
        }
        return id;
    };

    const attrLoc = (prog: WebGLProgram, name: string): number => {
        const key = `${idOf(prog)}:${name}`;
        let loc = attribCache.get(key);
        if (loc === undefined) {
            loc = gl.getAttribLocation(prog, name);
            attribCache.set(key, loc);
        }
        return loc;
    };

    const uniLoc = (prog: WebGLProgram, name: string): WebGLUniformLocation | null => {
        const key = `${idOf(prog)}:${name}`;
        if (!uniCache.has(key)) uniCache.set(key, gl.getUniformLocation(prog, name));
        return uniCache.get(key) ?? null;
    };

    const bindAttr = (prog: WebGLProgram, name: string, buf: WebGLBuffer, size: number): void => {
        const loc = attrLoc(prog, name);
        if (loc < 0) return;
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    };

    const stats = opts.stats ? createStats(gl, '__skyStats') : null;

    /*
     * SIXTY FRAMES A SECOND, NOT THE MONITOR'S. requestAnimationFrame runs at
     * the display's refresh rate, and on a 240Hz panel this loop measured
     * 239 frames a second — four times the draw calls and four times the
     * canvas composites of a 60Hz screen, for a sky whose drift moves a
     * fraction of a pixel per frame either way. The owner's GPU sat at 95%
     * idle. A frame is skipped when the last one was under 15ms ago.
     */
    let lastRender = 0;

    const frame = (now: number): void => {
        if (!running) return;
        if (now - lastRender < minFrameMs) {
            raf = requestAnimationFrame(frame);
            return;
        }
        lastRender = now;
        const t0f = performance.now();
        stats?.begin();
        resize();

        const t = (now - start) / 1000;
        const dt = Math.min((now - last) / 1000, 0.05);
        last = now;
        if (dayMix !== dayTarget) {
            const step = dt / 0.9;
            dayMix = dayMix < dayTarget ? Math.min(dayTarget, dayMix + step) : Math.max(dayTarget, dayMix - step);
        }
        const night = 1 - dayMix;

        // Sample over a couple of seconds before deciding — a single slow frame
        // is a garbage collection, not a slow machine.
        accMs += dt * 1000;
        accFrames++;
        if (accFrames >= 90) {
            // Relative to the cap, not a fixed 26ms: under a 30fps cap every
            // interval is 33ms, and an absolute threshold would have marked
            // a phone as slow on the first sample and thrown away the
            // resolution the cap was there to afford.
            if (accMs / accFrames > frameMs * 1.55 && quality > 0) quality--;
            accMs = 0;
            accFrames = 0;
        }

        const W = canvas.width;
        const H = canvas.height;
        const twinkle = opts.animate ? 1 : 0;

        /*
         * THE GROUND GETS THE DRAG, NOT THE DRIFT.
         *
         * The ambient drift is 0.0012 rad/s, and the comment above records why
         * it is already that low: at 0.0045 the stars were sliding across the
         * pixel grid and reading as wild twinkling. A city is the same fault
         * with far more to trip over — 2,200 buildings are tens of thousands of
         * hard silhouette edges, and every one of them crawls. Measured at
         * rest, the city canvas churned 8.3% of its pixels HARD between frames
         * 220ms apart while the star field managed 0.46%, and it stayed at 8.3%
         * with the window pattern switched off entirely. The windows were never
         * the problem; the motion under them was.
         *
         * So the city holds still until the visitor actually drags it. The sky
         * keeps its drift, because a star is a soft sprite and can afford one.
         * The two slowly diverge in absolute heading over a long session, which
         * nobody can perceive and which is a far smaller cost than a backdrop
         * that shimmers behind the text forever.
         */
        opts.onFrame?.(yaw - driftYaw, pitch);

        if (!dragging) {
            // Inertia, then a drift so slow it reads as the sky turning rather
            // than as an animation. Real skies move 15 arcseconds a second.
            velYaw *= Math.pow(0.02, dt);
            velPitch *= Math.pow(0.02, dt);
            yaw += velYaw;
            pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, pitch + velPitch));
            idle += dt;
            // 0.0012 rad/s, down from 0.0045.
            //
            // The drift was the flashing. A star is a four-pixel sprite with a
            // peaked core, so its brightest sample depends on where between two
            // pixels its centre lands — and at the old rate that moved a
            // quarter of a pixel between frames, which measured as 577 pixels
            // per frame swinging more than 40 levels, with peaks at 160. With
            // motion off the same patch measured a maximum jump of 4. The stars
            // were not twinkling wildly; they were sliding across the grid.
            //
            // This is also closer to honest: the real sky turns at about
            // 7e-5 rad/s, so 0.0045 was sixty times too fast for something
            // meant to read as the Earth turning rather than as an animation.
            if (opts.animate) {
                const d = dt * 0.0012;
                yaw += d;
                // Tracked separately so the ground can decline it — see the
                // note where `onFrame` is called.
                driftYaw += d;
            }
        }
        buildView();

        gl.disable(gl.DEPTH_TEST);

        // Everything below draws into the scene target so the bloom pass has
        // something to read. Quarter resolution for the blur is plenty: it is a
        // blur, and the one thing nobody can see in it is detail.
        const bw = Math.max(1, W >> 2);
        const bh = Math.max(1, H >> 2);
        const useBloom = bloomOk && quality >= 2 && dayMix < 0.5;
        if (useBloom) {
            sizeTarget(scene, W, H);
            sizeTarget(bloomA, bw, bh);
            sizeTarget(bloomB, bw, bh);
            gl.bindFramebuffer(gl.FRAMEBUFFER, scene.fb);
            gl.viewport(0, 0, W, H);
        }

        // 1 — sky
        gl.disable(gl.BLEND);
        gl.useProgram(skyProg);
        bindAttr(skyProg, 'aPos', quad, 2);
        gl.uniform2f(uSky.res, W, H);
        gl.uniform1f(uSky.time, t);
        gl.uniform1f(uSky.focal, FOCAL);
        gl.uniformMatrix3fv(uSky.viewInv, false, viewInv);
        gl.uniform1f(uSky.horizon, HORIZON);
        gl.uniform1f(uSky.glow, 1);
        gl.uniform1f(uSky.day, dayMix);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, milkyWay.tex);
        gl.uniform1i(uSky.mw, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);

        // 2 — constellation figures, under the stars they connect. They fade
        // up when the sky has been still for a moment and out the instant it
        // is touched, so they are an invitation rather than a permanent grid.
        const figures = Math.min(1, Math.max(0, (idle - 1.4) / 2.2)) * 0.62;
        figuresNow = figures;
        if (figures > 0.01) {
            gl.useProgram(lineProg);
            bindAttr(lineProg, 'aDir', lineBuf, 3);
            bindAttr(lineProg, 'aCon', lineConBuf, 1);
            gl.uniformMatrix3fv(uLine.view, false, view);
            gl.uniform1f(uLine.focal, FOCAL);
            gl.uniform2f(uLine.res, W, H);
            gl.uniform1f(uLine.alpha, figures);
            gl.uniform1f(uLine.hover, hoverCon);
            gl.uniform1f(uLine.day, dayMix);
            gl.drawArrays(gl.LINES, 0, lineArray.length / 3);
        }

        // 3 — stars
        gl.useProgram(starProg);
        bindAttr(starProg, 'aDir', dirBuf, 3);
        bindAttr(starProg, 'aMag', magBuf, 1);
        bindAttr(starProg, 'aCi', ciBuf, 1);
        gl.uniformMatrix3fv(uStar.view, false, view);
        gl.uniform1f(uStar.focal, FOCAL);
        gl.uniform2f(uStar.res, W, H);
        gl.uniform1f(uStar.dpr, dpr);
        gl.uniform1f(uStar.time, t);
        gl.uniform1f(uStar.twinkle, twinkle);
        // By day the stars fade to a fifth rather than out: the brightest
        // still show, faintly, on the blue — the sky stays the same sky.
        gl.uniform1f(uStar.dim, 0.22 + 0.78 * night);
        gl.drawArrays(gl.POINTS, 0, starCount);

        // 4 — transits and traffic. Procedural, not orbital: real TLEs need a
        // feed that goes stale and 30 kB of SGP4 to be right about something
        // nobody can verify at this scale.
        if (opts.animate) {
            // Project a sky direction the same way the star vertex shader does.
            const aspect = W / H;
            const place = (
                d: readonly [number, number, number],
                i: number,
                size: number,
                bright: number,
            ): void => {
                const vx = view[0] * d[0] + view[3] * d[1] + view[6] * d[2];
                const vy = view[1] * d[0] + view[4] * d[1] + view[7] * d[2];
                const vz = view[2] * d[0] + view[5] * d[1] + view[8] * d[2];
                if (vz <= 0.03) {
                    // Behind the camera. Park it off-clip rather than drawing
                    // it in the wrong place, which is what "the satellite never
                    // leaves the frame" looked like.
                    ptMeta[i * 2 + 1] = 0;
                    ptPos[i * 2] = 9;
                    ptPos[i * 2 + 1] = 9;
                    return;
                }
                ptPos[i * 2] = (vx / vz) * FOCAL / aspect;
                ptPos[i * 2 + 1] = (vy / vz) * FOCAL;
                ptMeta[i * 2] = size * dpr;
                ptMeta[i * 2 + 1] = bright;
                ptCol[i * 3] = 1.0;
                ptCol[i * 3 + 1] = 0.97;
                ptCol[i * 3 + 2] = 0.9;
            };

            for (let i = 0; i < TRANSITS; i++) {
                const tr = transits[i];
                if (tr.meteor) {
                    // Visible for a fraction of a second, once in a while.
                    const cycle = ((t + tr.phase * tr.period) % tr.period) / tr.period;
                    const win = (cycle - 0.5) * 26;
                    const alive = Math.max(0, 1 - win * win);
                    const a = tr.phase * 6.283 + win * 0.05;
                    place(
                        [
                            tr.u[0] * Math.cos(a) + tr.v[0] * Math.sin(a),
                            tr.u[1] * Math.cos(a) + tr.v[1] * Math.sin(a),
                            tr.u[2] * Math.cos(a) + tr.v[2] * Math.sin(a),
                        ],
                        i,
                        3.6,
                        alive * 1.6,
                    );
                } else {
                    const a = tr.phase * 6.283 + t * tr.rate;
                    place(
                        [
                            tr.u[0] * Math.cos(a) + tr.v[0] * Math.sin(a),
                            tr.u[1] * Math.cos(a) + tr.v[1] * Math.sin(a),
                            tr.u[2] * Math.cos(a) + tr.v[2] * Math.sin(a),
                        ],
                        i,
                        2.4,
                        0.6,
                    );
                }
            }

            // Traffic. Panned with the city at the near layer's rate, so the
            // road stays attached to the buildings it runs past.
            //
            // Two points per vehicle — a warm headlight leading and a red tail
            // trailing — because one dot at this size is a speck, and a speck
            // has no direction. The pair is what reads as a car going somewhere.
            const pan = yaw * 0.16 * 0.99;
            for (let c = 0; c < CARS; c++) {
                const car = cars[c];
                let u = (car.phase + t * car.speed) % 1;
                if (!car.east) u = 1 - u;
                const x = ((u * 1.35 - 0.175 - pan * car.speed * 8) % 1.35 + 1.35) % 1.35;
                const cx = x * 2 - 1.35;
                const cy = car.y * 2 - 1;
                const dir = car.east ? 1 : -1;
                const len = car.far ? 0.009 : 0.013;
                const size = (car.far ? 4.6 : 6.8) * dpr;

                const head = TRANSITS + c * 2;
                ptPos[head * 2] = cx + dir * len;
                ptPos[head * 2 + 1] = cy;
                ptMeta[head * 2] = size;
                ptMeta[head * 2 + 1] = car.far ? 0.55 : 0.9;
                ptCol[head * 3] = 1.0; ptCol[head * 3 + 1] = 0.93; ptCol[head * 3 + 2] = 0.76;

                const tail = head + 1;
                ptPos[tail * 2] = cx - dir * len;
                ptPos[tail * 2 + 1] = cy;
                ptMeta[tail * 2] = size * 0.72;
                ptMeta[tail * 2 + 1] = car.far ? 0.34 : 0.55;
                ptCol[tail * 3] = 1.0; ptCol[tail * 3 + 1] = 0.24; ptCol[tail * 3 + 2] = 0.17;
            }
        }

        // 5 — the horizon: painted strips when there are any, the shader's own
        // city when there are not.
        //
        // Both turn WITH the drag and both turn SLOWER than the sky — that
        // differential is the parallax that makes the horizon read as far away
        // rather than as a backdrop stuck to the stars. Mounting an opaque
        // photo plate over this pass used to skip it outright, and the drag
        // lost its answer on the ground.
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

        const drawGround = opts.drawGround !== false;

        if (!drawGround) {
            // Nothing here. The 3D city owns the lower frame.
        } else if (panoProg && uPano) {
            // Horizontal field of view, from the vertical one the whole scene
            // is built on. A strip's arc is stated in radians of yaw, so this
            // is what converts it into a scale on screen.
            const arcX = 2 * Math.atan(Math.tan(32 * DEG) * (W / H));

            gl.useProgram(panoProg);
            bindAttr(panoProg, 'aPos', quad, 2);
            gl.activeTexture(gl.TEXTURE0);
            gl.uniform1i(uPano.tex, 0);

            for (const strip of strips) {
                if (!strip.tex) continue;
                const { spec } = strip;
                const scale = arcX / spec.arc;
                // One texture width covers `1 / scale` of the screen width, so
                // an undistorted strip is that times the art's own aspect —
                // expressed against the screen HEIGHT, which is what uBand is
                // measured in.
                const band = (strip.ratio / scale) * (W / H);

                const draw = (tex: WebGLTexture, dim: number): void => {
                    gl.bindTexture(gl.TEXTURE_2D, tex);
                    gl.uniform1f(uPano.offset, (yaw * spec.pan) / spec.arc);
                    gl.uniform1f(uPano.scale, scale);
                    gl.uniform2f(uPano.band, spec.bottom, band);
                    gl.uniform1f(uPano.dim, dim);
                    gl.drawArrays(gl.TRIANGLES, 0, 3);
                };

                draw(strip.tex, spec.dim ?? 1);

                if (strip.lights) {
                    // Additive and breathing. The emissive sibling is the only
                    // thing on the strip that is allowed to change, which is
                    // why the lit windows are painted THERE and not into the
                    // plate underneath.
                    const breath = twinkle ? 0.82 + 0.18 * Math.sin(t * 0.6 + spec.pan * 9) : 1;
                    gl.blendFunc(gl.ONE, gl.ONE);
                    draw(strip.lights, breath);
                    gl.blendFuncSeparate(
                        gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA,
                    );
                }
            }
        } else {
            gl.useProgram(cityProg);
            bindAttr(cityProg, 'aPos', quad, 2);
            gl.uniform2f(uCity.res, W, H);
            gl.uniform1f(uCity.time, t);
            gl.uniform1f(uCity.pan, yaw * 0.16);
            gl.uniform1f(uCity.horizon, HORIZON);
            gl.uniform1f(uCity.twinkle, twinkle);
            gl.uniform1f(uCity.plate, 0);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        }

        // 6 — transits and traffic.
        if (opts.animate) {
            gl.blendFunc(gl.ONE, gl.ONE);
            gl.useProgram(pointProg);
            gl.uniform1f(uniLoc(pointProg, 'uDim'), night);
            const upload = (buf: WebGLBuffer, data: Float32Array, name: string, size: number): void => {
                gl.bindBuffer(gl.ARRAY_BUFFER, buf);
                gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
                const loc = attrLoc(pointProg, name);
                gl.enableVertexAttribArray(loc);
                gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
            };
            upload(ptPosBuf, ptPos, 'aPos', 2);
            upload(ptMetaBuf, ptMeta, 'aMeta', 2);
            upload(ptColBuf, ptCol, 'aCol', 3);
            gl.drawArrays(gl.POINTS, 0, POINTS);
        }

        // 7 — bloom, and the composite back to the screen.
        if (useBloom) {
            gl.disable(gl.BLEND);

            const post = (prog: WebGLProgram, target: Target | null, vw: number, vh: number): void => {
                gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fb : null);
                gl.viewport(0, 0, vw, vh);
                gl.useProgram(prog);
                bindAttr(prog, 'aPos', quad, 2);
            };

            post(brightProg!, bloomA, bw, bh);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, scene.tex);
            gl.uniform1i(uniLoc(brightProg!, 'uTex'), 0);
            gl.uniform1f(uniLoc(brightProg!, 'uThreshold'), 0.52);
            gl.drawArrays(gl.TRIANGLES, 0, 3);

            post(blurProg!, bloomB, bw, bh);
            gl.bindTexture(gl.TEXTURE_2D, bloomA.tex);
            gl.uniform1i(uniLoc(blurProg!, 'uTex'), 0);
            gl.uniform2f(uniLoc(blurProg!, 'uStep'), 1 / bw, 0);
            gl.drawArrays(gl.TRIANGLES, 0, 3);

            post(blurProg!, bloomA, bw, bh);
            gl.bindTexture(gl.TEXTURE_2D, bloomB.tex);
            gl.uniform1i(uniLoc(blurProg!, 'uTex'), 0);
            gl.uniform2f(uniLoc(blurProg!, 'uStep'), 0, 1 / bh);
            gl.drawArrays(gl.TRIANGLES, 0, 3);

            post(compProg!, null, W, H);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, scene.tex);
            gl.uniform1i(uniLoc(compProg!, 'uScene'), 0);
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, bloomA.tex);
            gl.uniform1i(uniLoc(compProg!, 'uBloom'), 1);
            gl.uniform1f(uniLoc(compProg!, 'uStrength'), 0.95);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            gl.activeTexture(gl.TEXTURE0);
        }

        stats?.end(performance.now() - t0f);
        raf = requestAnimationFrame(frame);
    };

    const onVisibility = (): void => {
        if (document.hidden) {
            running = false;
            cancelAnimationFrame(raf);
        } else if (!running) {
            running = true;
            last = performance.now();
            raf = requestAnimationFrame(frame);
        }
    };
    document.addEventListener('visibilitychange', onVisibility);

    const onLost = (e: Event): void => {
        e.preventDefault();
        running = false;
        cancelAnimationFrame(raf);
    };
    canvas.addEventListener('webglcontextlost', onLost);

    raf = requestAnimationFrame(frame);

    return {
        setDay(day: boolean): void {
            dayTarget = day ? 1 : 0;
        },
        setAnimate(animate: boolean): void {
            // Read fresh every frame (`opts.animate`, not a captured local),
            // so mutating the option object here is all a live toggle needs.
            opts.animate = animate;
        },
        destroy(): void {
            running = false;
            cancelAnimationFrame(raf);
            document.removeEventListener('visibilitychange', onVisibility);
            canvas.removeEventListener('webglcontextlost', onLost);
            surface.removeEventListener('pointerdown', onDown);
            surface.removeEventListener('pointermove', onMove);
            surface.removeEventListener('pointerup', onUp);
            surface.removeEventListener('pointercancel', onUp);
            surface.removeEventListener('pointermove', onHoverMove);
            surface.removeEventListener('pointerleave', onHoverLeave);
            surface.style.cursor = '';
            document.body.style.userSelect = '';
            gl.getExtension('WEBGL_lose_context')?.loseContext();
        },
    };
}
