import {
    AdditiveBlending,
    type Blending,
    BufferAttribute,
    BufferGeometry,
    ClampToEdgeWrapping,
    DataTexture,
    DoubleSide,
    GLSL3,
    HalfFloatType,
    LinearFilter,
    LinearMipmapLinearFilter,
    Matrix4,
    Mesh,
    NoBlending,
    OrthographicCamera,
    PerspectiveCamera,
    PlaneGeometry,
    Points,
    RGBAFormat,
    RepeatWrapping,
    Scene,
    ShaderMaterial,
    ShapeUtils,
    Vector2,
    WebGLRenderTarget,
    WebGLRenderer,
} from 'three';
import { createStats } from './frame-stats';
import { pickDpr } from './render-budget';

/**
 * THE CITY, IN THREE DIMENSIONS, FROM REAL BUILDINGS.
 *
 * ------------------------------------------------------------------- why this
 *
 * The procedural city this replaces was a fragment shader that invented
 * buildings from `hash21`. It failed for two reasons that no amount of tuning
 * addresses, and the operator named both on sight: it read as "simple repeating
 * patterns", and its road "doesn't align with the screen".
 *
 * Both are structural.
 *
 *   REPETITION. A hash picks a width and a height from a narrow distribution
 *   and stamps a regular window grid into the result. That is uniform
 *   irregularity, which the eye reads as a pattern. A real skyline is irregular
 *   because it is REAL — the Empire State Building is 443m because it is, not
 *   because a hash rolled high.
 *
 *   THE ROAD. It was a flat ribbon pinned at a fixed screen height with a
 *   dashed line painted down it in 2D. It had no vanishing point because there
 *   was no camera. You cannot fix perspective in a system that has no
 *   projection; you can only add more special cases that disagree.
 *
 * So this is the same move that fixed the sky. The old SVG star field drew
 * plausible points at plausible densities and read as noise; the HYG catalogue
 * replaced it and the sky became recognisable. Here, OpenStreetMap replaces the
 * hash and the city becomes a place. See `scripts/build-city-data.mjs`.
 *
 * ---------------------------------------------------------------- why three.js
 *
 * Not for detail — a framework does not draw a building. For PROJECTION.
 *
 * With a real camera, perspective is correct everywhere by construction: the
 * horizon lands where a horizon lands, buildings occlude each other correctly,
 * and turning your head moves near towers further across the frame than far
 * ones. That last one is the important one. The old shader faked parallax by
 * panning the whole layer at `yaw * 0.16`, which is a single number for a
 * property that is per-building — every tower slid at the same rate, which is
 * exactly what "flat" looks like.
 *
 * Here the camera simply rotates by the sky's own yaw. Nothing computes
 * parallax; it falls out of having geometry.
 *
 * ------------------------------------------------------ what a night city IS
 *
 * The first cut of this file had the geometry right and still read as a box
 * of boxes, and the reason is that it drew a city's SHAPES and none of its
 * LIGHT. Seen from a few hundred metres up, a city at night is almost entirely
 * light: strings of street lamps tracing every road, windows in two colours
 * (amber homes, blue-white offices) banded by floor, a warm haze that the far
 * city dissolves into, red beacons on the tall roofs, and the base of every
 * wall lit from the street below. The masonry is nearly irrelevant. Each of
 * those is one cheap effect here, and together they are what "lived in" means.
 *
 * -------------------------------------------------------------------- the cost
 *
 * three.js is a real dependency and this repo removed it once already for
 * leaving a 527 kB chunk. It is back deliberately, in a lazily-imported chunk
 * that no visitor pays for until the hero is on screen, and only the handful of
 * classes imported above — no loaders, no controls, no post-processing.
 * `ShapeUtils` is three's own earcut, already in the bundle, so the river and
 * park polygons cost no new dependency.
 */

export interface CityHandle {
    /** Resolves once the first frame has actually been drawn. */
    ready: Promise<void>;
    /** Drive the camera from the sky's own orientation. Radians. */
    setView(yaw: number, pitch: number): void;
    resize(): void;
    /**
     * Stop drawing but keep everything — geometry, textures, the context —
     * so a later `resume()` shows the city on its next frame instead of
     * decoding and uploading it again. Meant for the routes that hide the
     * city: a paused city costs no GPU time and holds the last frame.
     */
    pause(): void;
    resume(): void;
    /** Day or night. Crossfades over about a second. */
    setDay(day: boolean): void;
    /** Live toggle for the motion preference. Dragging keeps working either way. */
    setAnimate(animate: boolean): void;
    destroy(): void;
}

export interface CityOptions {
    /** Where `city.bin` lives. */
    base?: string;
    /** Traffic and beacon blink. Off under reduced motion; the city still stands. */
    animate: boolean;
    /** Frame-rate cap: 60 by default, 30 where the view cannot be dragged. */
    maxFps?: number;
    /** Device pixels per frame the canvas may fill — see render-budget.ts. */
    pixelBudget?: number;
    /** Start in daylight (the light theme). */
    day?: boolean;
    /**
     * Cap on buildings drawn, tallest first.
     *
     * The data is sorted by height precisely so this can be a truncation: what
     * it drops is always the least visible thing in the frame.
     */
    limit?: number;
}

/**
 * Metres. Where you are standing: INSIDE midtown, high up, not outside looking in.
 *
 * Standing outside the data was the obvious framing and it breaks the moment
 * you drag. A bounding box of buildings only covers a finite slice of the
 * horizon — about 50 degrees from 2.8km south — so half a turn of the sky
 * swept the city out of frame and left the viewer staring at empty ground.
 * Nothing about the art fixes that; the viewpoint is wrong.
 *
 * From inside, every azimuth has city in it and a full turn stays a full turn.
 * The height is chosen to clear the ordinary roofline (most of midtown is
 * under 150m) while staying well below the towers, so they still rise past you
 * and the skyline has something to be a skyline against.
 *
 * The distance question does not go away, it becomes a FOG question — see
 * `FOG_DENSITY`.
 */
const EYE_HEIGHT = 300;
const EYE_SOUTH = 1500;

/** Matches the star field's ~64 degree vertical field, so the two agree. */
const FOV_Y = 64;

/**
 * How far the camera tips UP from level, in radians.
 *
 * Up, not down — this was backwards at first and the reasoning is worth
 * keeping. Tipping the camera down raises the horizon on screen (look at your
 * feet and the skyline climbs); tipping it up lowers it. The skyline belongs in
 * the lower third, so the camera looks slightly above level and the ground
 * falls away below the frame.
 */
const TILT = 0.19;

/**
 * WHERE THE HOME VIEW POINTS, in radians of yaw. Along the avenues.
 *
 * Manhattan's grid runs about 29 degrees east of north. Looking due north
 * meant looking ACROSS the grid, and across the grid every street is hidden
 * behind the buildings flanking it — the occlusion arithmetic says a 100m
 * building hides 160m of ground from here, and the blocks are 80m deep. No
 * amount of lamp brightness fixes a street that is behind a wall.
 *
 * Looking ALONG the avenues, each one is a canyon that runs straight away
 * from the viewer to the vanishing point, and its whole length is visible at
 * once between the two rows of facades. That is the Manhattan night picture
 * everybody knows, and it costs nothing in sky: the tilt is unchanged.
 *
 * Negative, because a positive yaw in three.js turns the camera to its left
 * (west), and the avenues run north-north-EAST.
 */
const HOME_YAW = -0.506;

/**
 * THE HAZE IS WARM, and that is the horizon fix.
 *
 * It used to be the sky's own near-black ground colour, so the far city faded
 * to black and then met the sky's amber light-pollution band on a line — the
 * "hard horizon" complaint, and a real contradiction: the sky was drawing the
 * glow of a city whose own haze was black.
 *
 * A city's haze at night is lit by the city. This is the same amber the star
 * field uses for its airglow (`vec3(0.20, 0.12, 0.07)` at the horizon), at
 * the brightness the two meet at, so the far streets dissolve into the same
 * colour the sky is already fading down to. Nothing ends; the two canvases
 * agree about what the horizon is made of.
 */
const FOG_RGB: [number, number, number] = [0.0065, 0.0036, 0.0024];

/**
 * EVERY COLOUR IN THIS FILE IS LINEAR LIGHT, not a screen value.
 *
 * The scene renders into a half-float target, gets bloomed, is tonemapped
 * (ACES) and only then encoded to sRGB for the screen — see `createPost`. So
 * a wall is 0.003, a lit window is about 1.3, a street lamp is 4 and a
 * headlight is 6: numbers above 1 are the whole point, because they are what
 * blooms. If a colour here looks absurdly dark or absurdly bright for a
 * screen, that is because it is not one.
 */

/**
 * Per metre. Tuned to hide the edge of the data, which is the one thing that
 * gives away that this is a bounding box and not a city.
 *
 * From the middle, the far side of the box is 1.1-1.3km away. At this density
 * that is roughly 60% dissolved into haze and the last row of buildings has no
 * silhouette left to read as an edge. It is also simply what a city looks like
 * at night through its own air, so the number doing the hiding is the number
 * that would have been right anyway.
 */
const FOG_DENSITY = 0.00046;

/**
 * Metres of wall covered by one tile of the window texture. Buildings top out
 * at 443m, so nothing repeats vertically inside a single building.
 */
const WINDOW_TILE_M = 512;

/**
 * THE WINDOWS ARE A TEXTURE, and that is the whole fix for the artefacts.
 *
 * They were a procedural grid evaluated per fragment: `floor` the surface
 * position into a cell, hash the cell, draw a rectangle if it is lit. That
 * function has infinite frequency content, and no amount of `smoothstep`
 * antialiasing makes a per-fragment evaluation safe to point-sample — you get
 * moire against the pixel grid, which is the "black dots on the windows", and
 * it crawls the instant anything moves.
 *
 * A texture has mipmaps. The GPU prefilters it properly, trilinear plus
 * anisotropic, and a wall a kilometre away resolves to the correct average
 * glow instead of to whichever windows happened to land on a sample point.
 * This is the standard answer to sampling a high-frequency pattern and it is
 * the one thing the procedural version could never do.
 *
 * TWO CHANNELS. Red is how lit the pane is; green is its colour temperature,
 * amber to blue-white. One channel gave every window in the city the same
 * orange, and a city with one colour of light is a diagram of a city. Offices
 * run fluorescent and cold, homes and hotels run warm, and a single tower
 * usually holds both.
 *
 * REAL PROPORTIONS, half-metre texels. Bays were doubled to 8m at one point
 * so each pane landed on three pixels from 2.8km away; from inside the city
 * the nearest towers are a few hundred metres off and 8m panes read as toy
 * bricks. At 5m bays on 3.5m floors a near facade has the right density, and
 * the mipmaps still turn the far ones into the correct even glow — that was
 * always the texture's job, not the bay size's.
 *
 * BANDED BY FLOOR. Occupancy is rolled per floor, not per pane, because that
 * is how buildings are lit: a whole floor is a tenant, and a tower at night is
 * bright storeys between dark ones. Per-pane noise looks like static; per-floor
 * noise looks like a building.
 *
 * The vertical axis IS height above the street, so the occupancy falloff is
 * baked in: the upper floors are emptier and the very top is plant rooms.
 */
function windowTexture(): DataTexture {
    const N = 1024;             // 2 texels per metre, so a tile is 512m
    const TPM = 2;              // texels per metre
    const BAY_W = 5 * TPM;      // 5m bays
    const BAY_H = 7;            // 3.5m floors
    // RGBA: r lit brightness, g colour temperature, b the PANE MASK — every
    // bay's glass, lit or not, which is what a facade is made of by day.
    const data = new Uint8Array(N * N * 4);

    let seed = 1337;
    const rnd = (): number => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
    };

    const cols = Math.floor(N / BAY_W);
    const rows = Math.floor(N / BAY_H);
    for (let r = 0; r < rows; r++) {
        const metresUp = (r * BAY_H) / TPM;
        // Offices empty out with height; above ~240m it is mostly plant.
        const base = 0.40 - 0.20 * Math.min(1, metresUp / 240);
        // The floor is the unit. Most floors are patchy; a few are fully lit
        // (cleaners, a late team), and a few are dark end to end.
        const roll = rnd();
        const floorOcc = roll < 0.07 ? 0.90 : roll < 0.27 ? 0.06 : Math.min(0.72, base * (0.45 + rnd() * 1.3));
        // A floor leans warm or cool as a whole, with per-pane scatter.
        const floorTemp = rnd();
        for (let c = 0; c < cols; c++) {
            // A pane, inset inside its bay so the mullions stay dark.
            const x0 = c * BAY_W + 1;
            const x1 = c * BAY_W + BAY_W - 1;
            const y0 = r * BAY_H + 1;
            const y1 = r * BAY_H + BAY_H - 1;
            const on = rnd() <= floorOcc;
            const v = on ? 150 + Math.round(rnd() * 105) : 0;
            const t = on ? Math.round(255 * Math.min(1, Math.max(0, floorTemp * 0.7 + rnd() * 0.3))) : 0;
            for (let y = y0; y < y1 && y < N; y++)
                for (let x = x0; x < x1 && x < N; x++) {
                    const i = (y * N + x) * 4;
                    data[i] = v;
                    data[i + 1] = t;
                    data[i + 2] = 255;
                    data[i + 3] = 255;
                }
        }
    }

    const tex = new DataTexture(data, N, N, RGBAFormat);
    tex.wrapS = RepeatWrapping;
    tex.wrapT = RepeatWrapping;
    tex.magFilter = LinearFilter;
    tex.minFilter = LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
}

const VERT = /* glsl */ `
precision highp float;

in vec2  aSurf;    // (metres along the wall, metres up) — flats marked by y < 0
in float aSeed;    // per-building, constant across its vertices
in float aHeight;  // the building's full height, so the shader knows the top

out vec2  vSurf;
out float vSeed;
out float vDepth;
out float vHeight;
out vec3  vNormal;
out vec3  vWorld;

void main() {
    vSurf = aSurf;
    vSeed = aSeed;
    vHeight = aHeight;
    vNormal = normal;
    vWorld = position;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
precision highp float;

in vec2  vSurf;
in float vSeed;
in float vDepth;
in float vHeight;
in vec3  vNormal;
in vec3  vWorld;

out vec4 outColor;

uniform sampler2D uWindows;
uniform vec3  uFog;
uniform float uFogDensity;
uniform float uTileM;
uniform float uFades;   // 1 on the ground plane, 0 on everything built
uniform float uTime;    // drives the waves; unset (zero) on the building material
uniform float uTempShift;
uniform float uLitScale;
uniform float uLitCut;
uniform float uWorldRadius;
uniform vec3  uCrownA;
uniform vec3  uCrownB;
uniform float uDay;     // 0 night .. 1 day
#ifdef WATER_REFLECTION
uniform sampler2D uRefl;     // the lit city, rendered from below the water
uniform vec2  uViewport;     // drawing buffer size, for gl_FragCoord
#endif

// A small value noise for the water, world-space, so the wave lattice is
// broken by something that is not itself a lattice.
float whash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(whash(i), whash(i + vec2(1.0, 0.0)), f.x),
               mix(whash(i + vec2(0.0, 1.0)), whash(i + vec2(1.0, 1.0)), f.x), f.y);
}

void main() {
    // Masonry. Not black — a black silhouette is a cutout, and at this scale
    // the near towers still catch a little of the city glow.
    vec3 wall = vec3(0.0032, 0.0026, 0.0036);
    // Two lamps, and everything between them: incandescent amber for homes and
    // hotels, fluorescent blue-white for offices. Linear, HDR.
    vec3 warm = vec3(0.80, 0.40, 0.14);
    vec3 cool = vec3(0.42, 0.60, 0.92);

    float up = vNormal.y;
    float lit = 0.0;
    float fogScale = 1.0;
    vec3 col;
    // Daylight, computed alongside the night. The water fills dayCol inside
    // its own branch, where the wave normal is in scope; everything else is
    // coloured in the DAYLIGHT block below.
    vec3 dayCol = vec3(0.0);
    bool dayDone = false;
    // Light that shows by day too: a few lit windows, LED glass, bulbs.
    vec3 dayLit = vec3(0.0);
    vec3 sunDir = normalize(vec3(0.35, 0.80, 0.48));
    vec3 skyDay = vec3(0.45, 0.62, 0.90);
    bool isFlat = (up >= 0.5) && (vSurf.y < -1.5);

    // The world ends at the ridge. Water polygons run on for kilometres past
    // it and used to show over the low saddles; they stop here.
    if (isFlat && vSurf.y > -5.5 && length(vWorld.xz) > uWorldRadius) discard;

    if (up < 0.5) {
        /* WALLS. One texture fetch, mipmapped and anisotropically filtered.
           The horizontal offset is per building so no two towers show the same
           pattern; the vertical axis is real height, so the occupancy falloff
           baked into the texture lands on the right floors. */
        vec2 tuv = vec2((vSurf.x + vSeed * 337.0) / uTileM, vSurf.y / uTileM);
        vec2 w = texture(uWindows, tuv).rg;
        /* FEWER WINDOWS, honestly. Each lit pane carries a random brightness
           in the texture; cutting below a threshold switches panes off. Up
           close only — a mipmapped wall two kilometres away is an AVERAGE of
           lit and dark, and the same cut would black it out — so the cut
           fades with distance and the scale takes over, which is what fewer
           lit windows look like from far away anyway. */
        float cut = smoothstep(uLitCut - 0.06, uLitCut + 0.06, w.r);
        float nearness = 1.0 - smoothstep(400.0, 1600.0, vDepth);
        lit = min(1.0, w.r * mix(1.0, cut, nearness) * uLitScale);

        /* Colour temperature: the building leans one way (a hotel is amber
           end to end, an office block is cold), and each floor scatters
           around that. */
        float bias = fract(vSeed * 7.31);
        float temp = clamp(mix(bias, w.g, 0.45) * 1.25 - 0.12 + uTempShift, 0.0, 1.0);
        vec3 light = mix(warm, cool, temp);

        /* FACES. A fixed world-space light so that the two sides of a corner
           differ, which is the whole difference between a prism and a box
           drawn flat. World space, not view space, so dragging the sky does
           not swim the shading across every facade. */
        vec3 N = gl_FrontFacing ? vNormal : -vNormal;
        float facing = dot(normalize(N), normalize(vec3(0.35, 0.0, 0.94)));
        float shade = 0.72 + 0.28 * facing;

        /* THE STREET LIGHTS THE WALL. Every lamp below throws amber up the
           first few storeys; this is what makes a base read as standing on a
           lit street rather than floating in ink, and it is the cheapest
           depth cue in the frame. */
        vec3 street = vec3(0.075, 0.036, 0.013) * exp(-vSurf.y / 26.0);

        col = (wall + street) * shade + light * lit;

        /* LED FACADES. A few towers run colour on their glass: the panes
           cycle slowly through a hue, floor by floor and bay by bay, the
           way a media facade does. Night and, dimmer, day. */
        vec3 ledGlow = vec3(0.0);
        if (fract(vSeed * 11.3) < 0.02 && vHeight > 90.0 && vHeight < 260.0) {
            // One hue per tower, drifting slowly, with a soft gradient up the
            // floors — a lit facade, not a rainbow. Bands of floors sit dark.
            float hue = fract(uTime * 0.02 + vSeed * 3.7 + floor(vSurf.y / 3.5) * 0.006);
            vec3 ledCol = 0.55 + 0.45 * cos(6.2831853 * (hue + vec3(0.0, 0.33, 0.67)));
            float band = step(0.35, fract(vSeed * 4.4 + floor(vSurf.y / 3.5) * 0.19));
            float ledLit = texture(uWindows, tuv).b * band * 0.7;
            ledGlow = ledCol * ledLit;
            col += ledGlow * 0.5;
            lit = max(lit, ledLit);
        }

        /* HOLIDAY LIGHTS. Strings of coloured bulbs along some parapets,
           each bulb blinking on its own clock. */
        vec3 bulbs = vec3(0.0);
        float belowTop = vHeight - vSurf.y;
        if (fract(vSeed * 17.1) < 0.04 && vHeight > 25.0 && vHeight < 170.0 && belowTop < 2.2) {
            float bulbId = floor(vSurf.x / 1.8);
            float on = step(0.35, fract(fract(sin(bulbId * 12.9898 + vSeed * 78.233) * 43758.5453) + uTime * 0.7));
            float bulb = 1.0 - smoothstep(0.18, 0.32, abs(fract(vSurf.x / 1.8) - 0.5));
            vec3 bulbCol = 0.5 + 0.5 * cos(6.2831853 * (fract(bulbId * 0.31 + vSeed) + vec3(0.0, 0.33, 0.67)));
            bulbs = bulbCol * bulb * on * 2.5;
            col += bulbs;
            lit = max(lit, bulb * on);
        }

        // By day a fifth of the lit windows still show, and so do the LED
        // glass and the bulbs — variance the sun alone does not give.
        dayLit = light * lit * 0.22 + ledGlow * 0.3 + bulbs * 0.35;

        /* CROWNS. Manhattan lights the tops of its towers — the Empire State,
           Chrysler, One Vanderbilt — and a skyline without a single lit crown
           is a bar chart. Every tower over 250m gets one, about half of those
           over 160m, and the colour is per building: gold or white. */
        if (vHeight > 160.0) {
            float has = max(step(0.45, fract(vSeed * 5.17)), step(250.0, vHeight));
            vec3 crownCol = mix(uCrownA, uCrownB, step(0.6, fract(vSeed * 9.7)));
            float below = vHeight - vSurf.y;
            /* A neon strip along the parapet — the tube itself, equally
               bright from every angle — and its spill down the wall. The
               spill is LIGHT ON A SURFACE, so it takes the face shading:
               the two sides of a corner get different amounts, which is
               what keeps the tower a prism instead of a pink slab. And it
               is short. The first cut washed ten storeys in a flat tint that
               ended dead at every edge of the building; a floodlight on a
               parapet lights the top two or three and is gone. */
            float parapet = 1.0 - smoothstep(1.5, 3.5, below);
            float spill = exp(-below / 6.0) * 0.07 * shade;
            float crown = (parapet * 0.6 + spill) * has;
            col += crownCol * crown;
            lit = max(lit, crown);
        }
    } else if (vSurf.y < -6.5) {
        /* THE MOUNTAINS. The far ridge, a silhouette against the sky glow:
           darker than the haze, unfogged, because it IS the far end of the
           fog. The New Jersey hills are not this tall; the owner wanted a
           horizon you can see, and a silhouette you cannot see is not one.

           The crest is a treeline, not a curve: the top few per cent of
           each column is eaten by a hash of world position, so the edge is
           ragged at pixel scale the way trees and rock are. */
        /* Haze at the foot, dark at the crest. A flat dark band between the
           bright fogged plain and the bright sky read as a shadow lying
           across the skyline; graded, the hills rise out of the haze the way
           they do. */
        float up01 = clamp(vWorld.y / max(vHeight, 1.0), 0.0, 1.0);
        col = mix(uFog * 0.95, uFog * 0.22, pow(up01, 0.6));
        fogScale = 0.0;
    } else if (vSurf.y < -4.5) {
        // ISLANDS. Coastline rings drawn over the water: plain ground.
        col = vec3(0.0020, 0.0016, 0.0022);
    } else if (vSurf.y < -3.5) {
        // PARKS. Central Park at night is a dark void with a lit edge, and the
        // void is the recognisable part. Ever so slightly green.
        col = vec3(0.0009, 0.0016, 0.0008);
    } else if (vSurf.y < -2.5) {
        /* WATER. Darker than anything built, and it REFLECTS: at night a
           river is a black mirror of the sky's glow, brightest at a grazing
           angle near the horizon and nearly nothing straight down. A Fresnel
           term on the view angle does that in one line, and it is what makes
           the Hudson read as water rather than as a darker kind of tarmac. */
        vec3 toEye = normalize(cameraPosition - vWorld);
        vec3 skyGlow = vec3(0.016, 0.017, 0.022);

        /* A SURFACE, not a plane. Three octaves of wind-driven waves —
           swell at 130m, chop at 42m, ripple at 11m — summed as heights
           and differentiated into a normal. The finer octaves fade with
           distance, because an 11m wave two kilometres off is under a
           pixel and would only shimmer. What the normal drives: the
           Fresnel sheen (crests catch more sky), the reflection lookup (a
           tower's lights break into moving streaks), and a glint term that
           puts sparkle on the crests facing the sky glow. All of it moves
           with uTime; frozen, it is still a textured surface. */
        float dist = length(cameraPosition - vWorld);
        float fine = 1.0 - smoothstep(600.0, 1800.0, dist);
        float mid = 1.0 - smoothstep(1800.0, 4500.0, dist);
        vec2 P = vWorld.xz;
        float tW = uTime * 1.1;
        // (direction, wavelength m, amplitude m)
        vec2 d1 = normalize(vec2(0.80, 0.60)), d2 = normalize(vec2(-0.55, 0.83)), d3 = normalize(vec2(0.30, -0.95));
        float k1 = 6.2831853 / 130.0, k2 = 6.2831853 / 42.0, k3 = 6.2831853 / 11.0;
        float a1 = 1.4, a2 = 0.55 * mid, a3 = 0.14 * fine;
        float p1 = dot(d1, P) * k1 + tW * 0.9;
        float p2 = dot(d2, P) * k2 + tW * 1.7;
        float p3 = dot(d3, P) * k3 + tW * 3.1;
        // dh/dx and dh/dz of the summed sines.
        vec2 grad = d1 * (a1 * k1 * cos(p1)) + d2 * (a2 * k2 * cos(p2)) + d3 * (a3 * k3 * cos(p3));
        vec3 N = normalize(vec3(-grad.x, 1.0, -grad.y));

        float cosV = clamp(dot(N, toEye), 0.0, 1.0);
        float fresnel = pow(1.0 - cosV, 4.0);
        // Glint: the sky glow mirrored off the crests that face the eye.
        vec3 R = reflect(-toEye, N);
        // Broad glints on the crests that face the sky, moving with the
        // waves: this is the pattern you see on the surface even where there
        // is nothing to reflect.
        float glint = pow(clamp(R.y, 0.0, 1.0), 3.0) * (0.5 + fresnel);
        // A crest catches the glow from the far bank; a trough turns away.
        float crest = clamp(0.5 + 3.5 * dot(grad, normalize(P - cameraPosition.xz)), 0.0, 1.0);
        // Slate blue, not cobalt: night water under a city is dark with a
        // blue cast, and the reflections carry the colour.
        // Dark, nearly neutral, a hair of blue: the reflections carry the
        // colour, and a river at night is a black mirror before it is blue.
        col = vec3(0.0010, 0.0013, 0.0022) + skyGlow * (0.12 + 0.88 * fresnel) * (0.7 + 0.6 * crest) + skyGlow * glint * 1.8;
        /* The same water by day: a deeper blue, the sky in its Fresnel sheen,
           and the sun glittering off the crests that face it — which is what
           makes the ripples READ in daylight, where there is no city light
           to break up. */
        /* The three sines are a lattice, and by day the lattice showed: a
           regular grid of shaded crests, and moiré where 42m waves went
           sub-pixel a few kilometres out. So the wave terms are broken up by
           a slow value noise over the surface and faded out with distance —
           far water is sky-coloured and flat, as it is from a rooftop. */
        float wn = wnoise(P * 0.012 + vec2(uTime * 0.02, -uTime * 0.013));
        float wn2 = wnoise(P * 0.045 - vec2(uTime * 0.03, uTime * 0.02));
        float nearW = 1.0 - smoothstep(400.0, 1900.0, dist);
        float waveD = nearW * (0.35 + 0.65 * wn) * (0.6 + 0.6 * wn2);
        float sunGlit = pow(max(dot(R, sunDir), 0.0), 36.0) * waveD;
        float lit2 = 1.0 + 0.55 * (max(dot(N, sunDir), 0.0) - 0.5) * waveD;
        float crestD = 0.5 + (crest - 0.5) * waveD;
        dayCol = mix(vec3(0.06, 0.25, 0.55), skyDay, 0.18 + 0.62 * fresnel) * (0.75 + 0.5 * crestD) * lit2
               + vec3(1.0, 0.98, 0.92) * sunGlit * 1.4 + skyDay * glint * 0.35 * waveD;
        dayDone = true;
        // Water reflects the sky rather than sitting in the haze; half the fog.
        fogScale = 0.5;
#ifdef WATER_REFLECTION
        /* THE REFLECTION IS THE WATER. A planar mirror of the lit city,
           rendered from a camera flipped through y = 0, lands at the same
           screen position as the thing it reflects, so it is read straight
           off gl_FragCoord. The wave normal bends the lookup, so a reflected
           tower breaks into moving streaks; four taps spread vertically
           smear each light the way water does. Reflections count as lit so
           the haze does not swallow them. */
        vec2 uv = gl_FragCoord.xy / uViewport;
        uv += N.xz * vec2(0.035, 0.080);
        // By day the reflection is the sunlit city, a third of the surface.
        dayCol = mix(dayCol, texture(uRefl, uv).rgb, 0.30);
        vec3 refl = vec3(0.0);
        for (int k = 0; k < 4; k++) refl += texture(uRefl, uv - vec2(0.0, float(k) * 0.0035)).rgb;
        refl *= 0.25;
        col += refl * (0.35 + 0.65 * fresnel);
        lit = max(lit, min(1.0, dot(refl, vec3(0.33)) * 0.6));
#endif
    } else if (vSurf.y < -1.5) {
        /* PLAIN ASPHALT. Just the tarmac between the roads, which are drawn
           over this as their own geometry from 3,492 OpenStreetMap ways. */
        col = vec3(0.0020, 0.0016, 0.0022);
    } else {
        // Rooftops. Tar and gravel, and nothing lives up here —
        col = wall * 0.6;
        /* — except the light. A neon parapet throws as much onto the roof
           behind it as down the wall in front, and a black roof inside a
           glowing rim is exactly the "paint, not light" tell. vSurf.x on a
           roof is the distance in from the nearest edge (zero on the rim,
           see the fan in build()), so the wash is brightest at the rim and
           dies toward the middle, with a faint floor over the whole roof
           the way gravel picks up any light near it. */
        if (vHeight > 160.0) {
            float has = max(step(0.45, fract(vSeed * 5.17)), step(250.0, vHeight));
            vec3 crownCol = mix(uCrownA, uCrownB, step(0.6, fract(vSeed * 9.7)));
            float rim = exp(-vSurf.x / 5.0) * 0.07 + 0.010;
            float roofLit = rim * has;
            col += crownCol * roofLit;
            lit = max(lit, roofLit);
        }
    }

    /* AERIAL PERSPECTIVE. The far city fades into the haze, so depth reads as
       depth instead of as a wall of equally-dark boxes. Lit surfaces survive
       it longer than masonry does, which is what makes a distant city look
       like a field of lights. */
    float fog = (1.0 - exp(-vDepth * uFogDensity)) * fogScale;
    col = mix(col, uFog, fog * (1.0 - lit * 0.5));

    /* ---- DAYLIGHT ----
     * The same geometry under a sun instead of its own lamps. Nothing here
     * emits: walls are stone and glass lit from one direction, water is the
     * sky mirrored, parks are green, and distance goes to a blue-white haze
     * the way air does in daylight. Computed alongside the night and mixed
     * by uDay, so a theme toggle is a dawn rather than a cut. */
    if (uDay > 0.001) {
        vec3 hazeDay = vec3(0.46, 0.57, 0.74);
        float dfogScale = 1.0;
        if (dayDone) {
            /* water: done above, with its waves */
        } else if (up < 0.5) {
            vec3 Nd = normalize(gl_FrontFacing ? vNormal : -vNormal);
            float dif = max(dot(Nd, sunDir), 0.0);
            // Stone or glass, per building; the window texture's green
            // channel breaks the facade into panes, and glass throws the
            // sun back at you when a face is at the right angle.
            /* Four kinds of tower, by seed: warm stone, grey concrete, blue
               glass, dark glass. The window mask (texture blue) is the pane
               grid; on masonry the panes are dark glass set into the wall,
               on a curtain wall the panes ARE the wall and the mullions are
               the light lines between them. Mipmapping averages the grid at
               distance into a mid-tone with visible texture, which is what
               keeps far blocks from fusing into one pale mass. */
            float kind = fract(vSeed * 3.1);
            float glass = step(0.5, kind);
            vec3 albedo = kind < 0.25 ? vec3(0.44, 0.38, 0.31)
                        : kind < 0.5  ? vec3(0.33, 0.33, 0.34)
                        : kind < 0.75 ? vec3(0.50, 0.56, 0.64)
                                      : vec3(0.20, 0.23, 0.28);
            vec2 tuv2 = vec2((vSurf.x + vSeed * 337.0) / uTileM, vSurf.y / uTileM);
            float paneMask = texture(uWindows, tuv2).b;
            vec3 toEyeW = normalize(cameraPosition - vWorld);
            float spec = pow(max(dot(reflect(-sunDir, Nd), toEyeW), 0.0), 20.0);
            float shade = 0.20 + 0.16 * max(Nd.y, 0.0) + 0.95 * dif;
            // The street holds shadow: the lowest storeys of every tower sit
            // in the shade of their neighbours.
            shade *= 0.55 + 0.45 * (1.0 - exp(-vSurf.y / 40.0));
            vec3 paneCol = mix(vec3(0.09, 0.13, 0.20), skyDay * 0.55, pow(1.0 - max(dot(Nd, toEyeW), 0.0), 2.0));
            vec3 wallCol = albedo * shade;
            dayCol = mix(wallCol, mix(paneCol * (0.6 + 0.4 * shade), wallCol * 0.85, glass * 0.5), paneMask * (0.65 + 0.25 * glass));
            dayCol += vec3(1.0, 0.97, 0.90) * spec * (0.06 + 0.40 * glass) * paneMask;
            dayCol += dayLit;
        } else if (vSurf.y < -6.5) {
            // The hills: greener and clearer than the air between would
            // make them, so the horizon is scenery and not a pale rim.
            float up01 = clamp(vWorld.y / max(vHeight, 1.0), 0.0, 1.0);
            dayCol = mix(vec3(0.40, 0.50, 0.60), vec3(0.22, 0.34, 0.24), pow(up01, 0.6));
            dfogScale = 0.5;
        } else if (vSurf.y < -4.5) {
            dayCol = vec3(0.32, 0.36, 0.27);
        } else if (vSurf.y < -3.5) {
            // Parks: clumps of trees over lawn, not one flat green.
            float tn = wnoise(vWorld.xz * 0.05);
            dayCol = mix(vec3(0.30, 0.48, 0.22), vec3(0.13, 0.28, 0.11), smoothstep(0.35, 0.65, tn));
        } else if (vSurf.y < -1.5) {
            // Between the blocks: asphalt, with courtyards and pocket gardens
            // where the noise says so, so the gaps are not all the same grey.
            float cy = wnoise(vWorld.xz * 0.008);
            float cy2 = wnoise(vWorld.xz * 0.06 + 3.0);
            vec3 court = mix(vec3(0.20, 0.36, 0.16), vec3(0.30, 0.44, 0.20), cy2);
            dayCol = mix(vec3(0.13, 0.13, 0.14), court, smoothstep(0.54, 0.66, cy));
        } else {
            // Roofs: a fifth are gardens, a fifth carry plant, the rest gravel.
            float roofKind = fract(vSeed * 5.9);
            float rn = wnoise(vWorld.xz * 0.15);
            vec3 gravel = vec3(0.34, 0.33, 0.31);
            vec3 garden = mix(vec3(0.20, 0.36, 0.17), vec3(0.32, 0.48, 0.22), rn);
            vec3 plant = mix(vec3(0.24, 0.24, 0.25), vec3(0.42, 0.42, 0.44), step(0.5, rn));
            dayCol = (roofKind < 0.22 ? garden : roofKind < 0.42 ? plant : gravel) * (0.6 + 0.4 * sunDir.y);
        }
        float dfog = (1.0 - exp(-vDepth * uFogDensity * 0.13)) * dfogScale;
        dayCol = mix(dayCol, hazeDay, dfog);
        col = mix(col, dayCol, uDay);
    }

    /*
     * NOTHING DISSOLVES ANY MORE. The horizon used to be an alpha fade on an
     * endless plain; now the world is a disc that ends at the ridge, the
     * ridge is the horizon, and the sky is simply what is above the crest.
     */
    float alpha = 1.0;
    outColor = vec4(col, alpha);
}`;


/**
 * TRAFFIC, AS STREAKS.
 *
 * A street grid with nothing on it reads as a lattice, not a city — the
 * operator's word was "not lived in", and that is exactly what a road with no
 * cars is.
 *
 * The first cut drew each car as a point at physical car size, and from 300m
 * up a car is two to eleven pixels: "blurry pixels" was the accurate review.
 * What makes aerial traffic read is never the car. It is the long-exposure
 * photograph everyone has seen — rivers of white and red — and that is a
 * STREAK, not a dot. So each car is a short ribbon along its heading, bright
 * at the head and fading down its tail, in HDR so the bloom pass turns it
 * into the glow the photograph has.
 *
 * WHITE OR RED IS NOT A COIN FLIP. It used to be: half the cars were white
 * and half red by a random bit. It is geometry: you see headlights on a car
 * driving toward you and tail lights on one driving away, so the colour is
 * the sign of the dot product between the car's heading and the direction to
 * the camera. Turn the sky and the avenue's two streams swap colour, exactly
 * as they would.
 *
 * Positions are written on the CPU each frame by walking the real road
 * polylines by arc length. The city holds still; the traffic is the only thing
 * moving, which is also why it is gated on the motion preference.
 */
const CAR_COUNT = 6500;
/** Metres of streak, by road class. Faster roads leave longer trails. */
const CAR_STREAK_M = [90, 80, 70, 52, 40, 30, 26];
/** Which roads get the traffic: arterials carry most of it, as they do. */
const CAR_WEIGHT = [3.2, 3.2, 3.0, 2.0, 1.0, 0.45, 0.35];

const CAR_VERT = /* glsl */ `
precision highp float;

in vec3  aTail;   // where the streak ends; position is where it starts
in float aEnd;    // 0 at the tail, 1 at the head
in float aSide;   // -1 .. +1 across the ribbon

uniform float uPxScale;
uniform float uFogDensity;

out float vEnd;
out float vSide;
out vec3  vCol;
out float vFade;

void main() {
    vec3 head = position;
    vec3 along = head - aTail;
    float len = max(length(along), 0.01);
    vec3 dir = along / len;

    vec3 p = mix(aTail, head, aEnd);
    vec4 mvC = modelViewMatrix * vec4(p, 1.0);
    float depth = max(-mvC.z, 1.0);
    // Never thinner than about a pixel and a half, whatever the distance.
    float hw = max(1.1, depth * uPxScale * 0.8);
    vec3 perp = normalize(cross(vec3(0.0, 1.0, 0.0), dir));
    vec3 world = p + perp * (hw * aSide);

    // Headlights face you when the car is driving toward the camera; from
    // behind, you see its tail lights. Real, and free.
    float toward = dot(dir, normalize(cameraPosition - head));
    vec3 headCol = vec3(4.2, 3.9, 3.3);
    vec3 tailCol = vec3(4.0, 0.42, 0.14);
    vCol = mix(tailCol, headCol, smoothstep(-0.12, 0.12, toward));

    vFade = exp(-depth * uFogDensity * 0.5) * (1.0 - smoothstep(2400.0, 7000.0, depth));
    vEnd = aEnd;
    vSide = aSide;

    vec4 mv = modelViewMatrix * vec4(world, 1.0);
    gl_Position = projectionMatrix * mv;
}`;


const CAR_FRAG = /* glsl */ `
precision highp float;

in float vEnd;
in float vSide;
in vec3  vCol;
in float vFade;
out vec4 outColor;
uniform float uDay;

void main() {
    // Bright at the head, trailing off down the tail; soft across.
    float across = pow(clamp(1.0 - abs(vSide), 0.0, 1.0), 1.4);
    // Clamped before the power: an interpolated attribute can land a hair
    // below zero, and pow of a negative is NaN, which the bloom then spreads
    // into a square of nothing.
    float e = clamp(vEnd, 0.0, 1.0);
    float along = 0.06 + 0.94 * e * e * sqrt(e);
    float i = across * along * vFade * (1.0 - uDay);
    /* By day a car is a car, not a light: the head of the streak, solid,
       in a body colour — silver for the ones that carry headlights, red
       for the tail-light lane, so the two directions still read. */
    float dayI = across * smoothstep(0.60, 0.80, e) * vFade * uDay;
    vec3 dayCol = mix(vec3(0.95, 0.96, 1.0), vec3(0.95, 0.25, 0.18), step(0.5, vCol.r - vCol.g));
    if (i + dayI < 0.004) discard;
    outColor = vec4(vCol * i + dayCol * dayI * 1.4, i + dayI);
}`;

/**
 * THE REAL ROAD NETWORK, not a grid of cosines.
 *
 * 3,492 real ways at 105 kB — less than the buildings standing on them.
 *
 * Width and light colour both key off the road class. A motorway lit like a
 * residential street is most of why the first attempt read as a single flat
 * colour: real cities are a hierarchy, and the hierarchy is what the eye uses
 * to read one as a city.
 *
 * THE ROAD IS TWO THINGS, and the first cut drew only one of them.
 *
 *   1. THE LAMPS. A string of points along each kerb. From a height this is
 *      what a street IS at night — not a glowing strip but a dotted line of
 *      sodium or LED — and a point never blurs, never mis-joins on a curve and
 *      keeps its size in screen space at any distance. This carries the
 *      network. See `buildLamps`.
 *
 *   2. THE POOL. A dim ribbon of lit tarmac under them. This is the part that
 *      was blurry: it was drawn with a bright core and a soft falloff across a
 *      width that at distance is three pixels, which is blur by construction.
 *      Now it is a flat pool with a soft kerb, low enough that it reads as
 *      light ON the road rather than as the road itself.
 */
const ROAD_WIDTH_M = [30, 25, 20, 16, 13, 10, 9];
const ROAD_GLOW = [0.34, 0.28, 0.23, 0.18, 0.14, 0.11, 0.09];

/*
 * Two different lamps, because cities have two. Arterials carry white LED,
 * side streets sodium; which tints exactly is a property of the LOOK below.
 */

const ROAD_VERT = /* glsl */ `
precision highp float;

in vec2  aMiter;    // unit kerb direction at this vertex, scaled by 1/cos(theta/2)
in float aAcross;   // -1 at one kerb, +1 at the other
in float aHalf;     // half width in metres, by class
in float aGlow;     // per-class intensity
in vec3  aTint;     // per-class light colour

uniform float uPxScale;  // metres per pixel per metre of depth

out float vAcross;
out float vGlow;
out vec3  vTint;
out float vDepth;

void main() {
    /* WIDENED IN SCREEN SPACE. A 10m street from two kilometres is under a
       pixel and either vanishes or shimmers. The ribbon is extruded here, from
       the centre line, so its half-width can be clamped to a pixel and a bit:
       a road stays a line however far away it is. */
    vec4 mvC = modelViewMatrix * vec4(position, 1.0);
    float depth = max(-mvC.z, 1.0);
    float hw = max(aHalf, depth * uPxScale * 1.3);
    vec3 world = position + vec3(aMiter.x, 0.0, aMiter.y) * (hw * aAcross);

    vec4 mv = modelViewMatrix * vec4(world, 1.0);
    vAcross = aAcross;
    vGlow = aGlow;
    vTint = aTint;
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
}`;

const ROAD_FRAG = /* glsl */ `
precision highp float;

in float vAcross;
in float vGlow;
in vec3  vTint;
in float vDepth;

out vec4 outColor;
uniform float uDay;

uniform float uFogDensity;

void main() {
    // A flat pool of light with a soft kerb, antialiased on its own
    // derivative. Not a bright centre line: a street lamp lights the whole
    // carriageway, and a gradient across three pixels is just blur.
    float a = abs(vAcross);
    float aa = max(fwidth(a), 0.02);
    float pool = 1.0 - smoothstep(0.62 - aa, 1.0, a);

    float fog = 1.0 - exp(-vDepth * uFogDensity);
    vec3 col = vTint * (vGlow * pool) * (1.0 - fog * 0.7);
    // By day the lamps are off and the road is a paler strip than the
    // blocks it runs between (additive over the asphalt below).
    col = mix(col, vec3(0.05, 0.05, 0.055) * pool * (1.0 - fog * 0.8), uDay);

    float alpha = (1.0 - smoothstep(2400.0, 7000.0, vDepth)) * pool;
    outColor = vec4(col, alpha);
}`;

/**
 * STREET LAMPS. The thing that makes a road network read from above.
 *
 * One point every 30m along each kerb of every way, coloured by road class.
 * About 28,000 of them in one draw call, each a soft dot with a hot core and a
 * size clamped in screen space, so an avenue three kilometres off is still a
 * dotted line and the one under you is a row of lamps.
 */
const LAMP_SPACING_M = 30;
const LAMP_GLOW = [1.0, 1.0, 0.95, 0.85, 0.78, 0.72, 0.66];

const LAMP_VERT = /* glsl */ `
precision highp float;

in vec3  aTint;
in float aGlow;

uniform float uFogDensity;

out vec3  vTint;
out float vFade;

void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float dist = max(-mv.z, 1.0);
    vFade = aGlow * exp(-dist * uFogDensity * 0.95) * (1.0 - smoothstep(2400.0, 7000.0, dist));
    vTint = aTint;
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(5600.0 / dist, 1.5, 6.0);
}`;

const LAMP_FRAG = /* glsl */ `
precision highp float;

in vec3  vTint;
in float vFade;
out vec4 outColor;
uniform float uDay;

void main() {
    vec2 d = gl_PointCoord - 0.5;
    // smoothstep with edge0 > edge1 is undefined in GLSL ES; mobile
    // compilers take that literally. Ascending edges, inverted.
    float a = (1.0 - smoothstep(0.10, 0.5, length(d))) * vFade * (1.0 - uDay);
    if (a < 0.004) discard;
    outColor = vec4(vTint * a * 3.2, a);
}`;

/**
 * AVIATION BEACONS. Red lights on every tall roof, blinking out of phase.
 *
 * Small, cheap and instantly legible: nothing else in a night skyline is a
 * slow red pulse, so a handful of them say "tall buildings, real city" from
 * across the frame. Steady rather than blinking under reduced motion.
 */
const BEACON_MIN_H = 90;

const BEACON_VERT = /* glsl */ `
precision highp float;

in float aPhase;

uniform float uTime;
uniform float uBlink;
uniform float uFogDensity;

out float vA;

void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float dist = max(-mv.z, 1.0);
    // A slow pulse, most of the time on. Three hundred sharp blinks across
    // the frame, each with a bloom halo, read as the city flickering.
    float s = sin(uTime * 1.1 + aPhase * 6.2831853);
    float blink = mix(1.0, 0.45 + 0.55 * smoothstep(-0.2, 0.6, s), uBlink);
    vA = blink * exp(-dist * uFogDensity * 0.4);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(3800.0 / dist, 2.0, 5.0);
}`;

const BEACON_FRAG = /* glsl */ `
precision highp float;

in float vA;
out vec4 outColor;
uniform float uDay;

void main() {
    vec2 d = gl_PointCoord - 0.5;
    // Still on by day — a red aircraft light is visible against a blue sky,
    // and a skyline with no blink on it is a model.
    float a = (1.0 - smoothstep(0.12, 0.5, length(d))) * vA * (1.0 - 0.25 * uDay);
    if (a < 0.004) discard;
    outColor = vec4(vec3(5.0, 0.35, 0.18) * a, a);
}`;

/**
 * THE RENDERING PIPELINE, and why there is one.
 *
 * With every effect above in place the city still read as "simple", and the
 * reason was not any one effect: it was that light was being drawn as paint.
 * A window was a hard-edged rectangle at a fixed colour, a lamp a dot, a car a
 * dot. In a photograph of a night city almost nothing is a hard edge —
 * every source blooms into the air around it, the brightest sources most, and
 * that halo is what carries the sense of atmosphere and of a lit space
 * between the buildings. Without it, forty thousand crisp rectangles are a
 * spreadsheet however real the footprints are.
 *
 * So the scene renders into a half-float target in linear light, the bright
 * parts are pulled out and blurred down a five-level pyramid, and the result
 * is added back, tonemapped and encoded for the screen. That is the standard
 * HDR-plus-bloom recipe, written here in about a hundred lines rather than
 * imported from three's addons for one reason that matters:
 *
 * THE CANVAS IS TRANSPARENT. The star field is a separate canvas underneath,
 * and the addons' bloom composite writes alpha 1.0 everywhere, which would
 * turn the whole sky above the skyline opaque black. This composite grows the
 * alpha only where there is light — base coverage plus bloom energy — so the
 * sky stays the sky and a bright crown glows INTO it.
 *
 * Cost: one full-resolution half-float target (MSAA x4) and five small ones,
 * six full-screen passes. If the float target cannot be attached (checked
 * once, on the first frame) the scene renders straight to the canvas as
 * before, tonemapped in the shader by nothing — darker and flatter, but a
 * city.
 */
const FSQ_VERT = /* glsl */ `
precision highp float;
out vec2 vUv;
void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/* 13-tap downsample (Jimenez 2014): stable under motion, no fireflies. The
   first level also applies a soft-knee threshold so only light blooms. */
const DOWN_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTex;
uniform vec2  uTexel;     // of the SOURCE
uniform float uThreshold; // < 0 disables the knee (plain downsample)
uniform float uKnee;

vec3 s(float x, float y) { return texture(uTex, vUv + vec2(x, y) * uTexel).rgb; }

void main() {
    vec3 a = s(-2.0, 2.0), b = s(0.0, 2.0), c = s(2.0, 2.0);
    vec3 d = s(-2.0, 0.0), e = s(0.0, 0.0), f = s(2.0, 0.0);
    vec3 g = s(-2.0, -2.0), h = s(0.0, -2.0), i = s(2.0, -2.0);
    vec3 j = s(-1.0, 1.0), k = s(1.0, 1.0), l = s(-1.0, -1.0), m = s(1.0, -1.0);
    vec3 o = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;

    /* THE PYRAMID AMPLIFIES ONE BAD TEXEL INTO A SQUARE. A NaN or an
       infinity here, from any single fragment in the scene, is spread by the
       tent upsample into a block the size of the coarsest level — 32 to 64
       pixels — and the composite's alpha goes with it, so the sky shows
       through the city in a square. Refuse them, and cap the input: where
       forty streaks stack at an avenue's vanishing point the sum is in the
       hundreds, and a single hot texel blooms into a bright block the same way. */
    if (any(isnan(o)) || any(isinf(o))) o = vec3(0.0);
    o = min(o, vec3(12.0));

    if (uThreshold >= 0.0) {
        float br = max(o.r, max(o.g, o.b));
        float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
        soft = soft * soft / (4.0 * uKnee + 1e-4);
        float contrib = max(soft, br - uThreshold) / max(br, 1e-4);
        o *= contrib;
    }
    outColor = vec4(o, 1.0);
}`;

/* 9-tap tent upsample, added onto the level below. */
const UP_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform float uRadius;

vec3 s(float x, float y) { return texture(uTex, vUv + vec2(x, y) * uTexel * uRadius).rgb; }

void main() {
    vec3 o = s(-1.0, 1.0) + 2.0 * s(0.0, 1.0) + s(1.0, 1.0)
           + 2.0 * s(-1.0, 0.0) + 4.0 * s(0.0, 0.0) + 2.0 * s(1.0, 0.0)
           + s(-1.0, -1.0) + 2.0 * s(0.0, -1.0) + s(1.0, -1.0);
    outColor = vec4(o / 16.0, 1.0);
}`;

const COMPOSITE_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uBase;
uniform sampler2D uBloom;
uniform float uStrength;
uniform float uExposure;

vec3 aces(vec3 x) {
    const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}
vec3 toSrgb(vec3 c) {
    return mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

void main() {
    vec4 base = texture(uBase, vUv);
    if (any(isnan(base)) || any(isinf(base))) base = vec4(0.0);
    vec3 bloom = texture(uBloom, vUv).rgb * uStrength;

    /* No screen-space haze. There was a band here keyed to eye level; it
       spread over the stars like a filter, and its falloff stepped at the
       horizon line, which drew a dark horizontal line across the hills. The
       glow above the ridge is now geometry in the scene — see buildSkyGlow —
       so it sits on the crest in perspective and turns with the camera. */
    vec3 hdr = (base.rgb + bloom) * uExposure;
    vec3 col = toSrgb(aces(hdr));

    /* Alpha grows only where there is light, so the sky stays the sky. And
       the canvas is composited PREMULTIPLIED: a pixel whose colour exceeds
       its alpha is undefined, and browsers disagree about what to draw for
       it. The sRGB encode lifts dark values a long way (0.01 becomes 0.10),
       so a faint bloom over the sky would otherwise be exactly that pixel.
       Alpha is therefore never below the brightest channel. */
    float a = clamp(base.a + lum(bloom) * 1.6, 0.0, 1.0);
    a = max(a, max(col.r, max(col.g, col.b)));
    outColor = vec4(col, a);
}`;

interface Post {
    /** Render the scene through the pipeline to the canvas. */
    render(scene: Scene, camera: PerspectiveCamera): void;
    /** Resize every target to the drawing buffer. */
    resize(w: number, h: number): void;
    /** 0 night .. 1 day: trims the bloom and lifts the exposure. */
    setDay(day: number): void;
    dispose(): void;
}

function createPost(renderer: WebGLRenderer, look: Look, bypass = false): Post {
    const LEVELS = 5;
    const rtOpts = {
        type: HalfFloatType,
        format: RGBAFormat,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        wrapS: ClampToEdgeWrapping,
        wrapT: ClampToEdgeWrapping,
        generateMipmaps: false,
    };
    /*
     * NO MULTISAMPLING on the HDR target. A multisampled half-float
     * attachment plus a depth resolve blit is the one part of this pipeline
     * that real drivers implement differently from each other and from the
     * software rasteriser everything here was checked on. Edge antialiasing
     * is worth less than it sounds at this distance: a far building edge is a
     * pixel wide either way and the bloom softens it. Single-sampled is the
     * path every WebGL2 implementation gets right.
     */
    const hdr = new WebGLRenderTarget(2, 2, { ...rtOpts, depthBuffer: true, samples: 0 });
    const mips: WebGLRenderTarget[] = [];
    for (let i = 0; i < LEVELS; i++) mips.push(new WebGLRenderTarget(2, 2, { ...rtOpts, depthBuffer: false }));

    const quad = new Mesh(new PlaneGeometry(2, 2));
    quad.frustumCulled = false;
    const fsq = new Scene();
    fsq.add(quad);
    const ortho = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const pass = (frag: string, uniforms: Record<string, { value: unknown }>, blending: Blending = NoBlending): ShaderMaterial =>
        new ShaderMaterial({
            glslVersion: GLSL3,
            vertexShader: FSQ_VERT,
            fragmentShader: frag,
            uniforms,
            depthTest: false,
            depthWrite: false,
            transparent: blending !== NoBlending,
            blending,
        });

    const texel = new Vector2();
    const down = pass(DOWN_FRAG, {
        uTex: { value: null },
        uTexel: { value: texel },
        uThreshold: { value: -1 },
        uKnee: { value: 0.6 },
    });
    const up = pass(UP_FRAG, {
        uTex: { value: null },
        uTexel: { value: texel },
        uRadius: { value: 1.0 },
    }, AdditiveBlending);
    const composite = pass(COMPOSITE_FRAG, {
        uBase: { value: hdr.texture },
        uBloom: { value: mips[0].texture },
        uStrength: { value: look.bloomStrength },
        uExposure: { value: look.exposure },

    });

    const blit = (mat: ShaderMaterial, src: WebGLRenderTarget, dst: WebGLRenderTarget | null): void => {
        (mat.uniforms['uTex'] as { value: unknown }).value = src.texture;
        texel.set(1 / src.width, 1 / src.height);
        quad.material = mat;
        renderer.setRenderTarget(dst);
        renderer.render(fsq, ortho);
    };

    let ok: boolean | null = bypass ? false : null; // decided on the first frame

    return {
        render(scene, camera) {
            renderer.autoClear = false;
            if (ok === false) {
                renderer.setRenderTarget(null);
                renderer.clear();
                renderer.render(scene, camera);
                return;
            }

            renderer.setRenderTarget(hdr);
            renderer.clear();
            renderer.render(scene, camera);

            if (ok === null) {
                // A half-float MSAA colour attachment is nearly universal on
                // WebGL2, but "nearly" is exactly the case that renders a
                // black rectangle with no error. Ask once.
                const gl = renderer.getContext();
                ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
                if (!ok) {
                    renderer.setRenderTarget(null);
                    renderer.clear();
                    renderer.render(scene, camera);
                    return;
                }
            }

            // Bright pass into the first level, then straight downsamples.
            down.uniforms['uThreshold'].value = look.bloomThreshold;
            blit(down, hdr, mips[0]);
            down.uniforms['uThreshold'].value = -1;
            for (let i = 1; i < LEVELS; i++) blit(down, mips[i - 1], mips[i]);
            // Walk back up, each level adding its blur onto the sharper one.
            for (let i = LEVELS - 2; i >= 0; i--) blit(up, mips[i + 1], mips[i]);

            quad.material = composite;
            renderer.setRenderTarget(null);
            renderer.render(fsq, ortho);
        },
        setDay(day: number) {
            // Daylight has little to bloom and wants no lift from the tone
            // curve: bloom mostly off, exposure at unity.
            composite.uniforms['uStrength'].value = look.bloomStrength * (1 - 0.75 * day);
            composite.uniforms['uExposure'].value = look.exposure + (0.86 - look.exposure) * day;
        },
        resize(w, h) {
            if (hdr.width === w && hdr.height === h) return;
            hdr.setSize(w, h);
            for (let i = 0; i < LEVELS; i++) {
                const div = 2 ** (i + 1);
                mips[i].setSize(Math.max(1, Math.floor(w / div)), Math.max(1, Math.floor(h / div)));
            }
        },
        dispose() {
            hdr.dispose();
            for (const m of mips) m.dispose();
            quad.geometry.dispose();
            down.dispose();
            up.dispose();
            composite.dispose();
        },
    };
}

/** Metres from the origin to the ridge; nothing is drawn beyond it. */
const WORLD_RADIUS = 8200;

/** Linear HDR. Above this, light blooms; the knee softens the cut. */
const BLOOM_THRESHOLD = 0.75;
const BLOOM_STRENGTH = 0.55;
const EXPOSURE = 0.9;
/** The amber of light pollution at street level, linear. */
const HAZE_RGB: [number, number, number] = [0.020, 0.011, 0.006];

/**
 * THREE LOOKS, ONE FLAG. `?city=look:sodium`, `?city=look:cool`; the default
 * is `heavy`, the owner's pick from the contact sheet on 14 September.
 *
 * No reference image was ever supplied, so "still ugly" had no target and
 * every colour was a guess. A contact sheet turns that into a choice: the
 * same city under three palettes, captured on the owner's own GPU, and they
 * point at one. Everything a look touches is a number that already existed —
 * haze, fog, lamp tints, the warm/cool balance of the windows, bloom, crown
 * colours. Nothing structural changes between looks; that is the point.
 */
interface Look {
    /** Scene fog, linear. */
    fog: [number, number, number];
    fogDensity: number;
    /** Composite haze band, linear. */
    haze: [number, number, number];
    bloomStrength: number;
    bloomThreshold: number;
    exposure: number;
    /** Shifts every window toward cool (+) or warm (-). */
    tempShift: number;
    /** Dims every lit window; at distance this is what "fewer lit" looks like. */
    litScale: number;
    /** Panes dimmer than this go dark, up close. 0.5 keeps every pane, 0.8 about half. */
    litCut: number;
    /** Per road class, motorway first. */
    lampTints: [number, number, number][];
    lampScale: number;
    /** Two crown colours a tower picks between. */
    crownA: [number, number, number];
    crownB: [number, number, number];
}

const LOOKS: Record<string, Look> = {
    // Amber streets, warm haze, incandescent windows. New York as it is.
    sodium: {
        fog: FOG_RGB,
        fogDensity: FOG_DENSITY,
        haze: HAZE_RGB,
        bloomStrength: BLOOM_STRENGTH,
        bloomThreshold: BLOOM_THRESHOLD,
        exposure: EXPOSURE,
        tempShift: 0,
        litScale: 1,
        litCut: 0.5,
        lampTints: [
            [0.74, 0.84, 1.00], [0.78, 0.86, 1.00], [0.88, 0.90, 0.98],
            [1.00, 0.86, 0.62], [1.00, 0.72, 0.34], [1.00, 0.62, 0.24], [1.00, 0.58, 0.22],
        ],
        lampScale: 1,
        crownA: [1.5, 0.95, 0.32],
        crownB: [0.9, 1.15, 1.5],
    },
    // Blue-white LED streets, a colder thinner haze, offices dominant.
    // Tokyo from above.
    cool: {
        fog: [0.0045, 0.0052, 0.0075],
        fogDensity: 0.00040,
        haze: [0.010, 0.013, 0.020],
        bloomStrength: 0.5,
        bloomThreshold: 0.8,
        exposure: 0.95,
        tempShift: 0.35,
        litScale: 1.05,
        litCut: 0.55,
        lampTints: [
            [0.78, 0.88, 1.00], [0.80, 0.90, 1.00], [0.84, 0.92, 1.00],
            [0.88, 0.94, 1.00], [0.92, 0.96, 1.00], [0.95, 0.97, 1.00], [0.95, 0.97, 1.00],
        ],
        lampScale: 1.1,
        crownA: [0.9, 1.15, 1.5],
        crownB: [1.2, 1.3, 1.5],
    },
    // Thick air, heavy bloom, fewer lit windows, neon on the crowns.
    // Blade Runner's Los Angeles.
    heavy: {
        fog: [0.0110, 0.0060, 0.0090],
        fogDensity: 0.00072,
        haze: [0.034, 0.016, 0.026],
        bloomStrength: 0.9,
        bloomThreshold: 0.55,
        exposure: 0.85,
        tempShift: -0.1,
        litScale: 0.62,
        litCut: 0.80,
        lampTints: [
            [0.80, 0.86, 1.00], [0.80, 0.86, 1.00], [0.95, 0.85, 1.00],
            [1.00, 0.78, 0.55], [1.00, 0.66, 0.30], [1.00, 0.55, 0.25], [1.00, 0.50, 0.30],
        ],
        lampScale: 0.9,
        crownA: [2.4, 0.5, 1.6],
        crownB: [0.5, 2.0, 2.4],
    },
};

interface RoadWay {
    cls: number;
    pts: Float32Array;
}

interface Ground {
    roads: RoadWay[];
    water: Float32Array[];
    parks: Float32Array[];
    /** Islands: coastline rings drawn as ground OVER the water. */
    land: Float32Array[];
}

function decodeGround(buf: ArrayBuffer): Ground | null {
    const dv = new DataView(buf);
    if (dv.getUint32(0, true) !== 0x444e4743) return null; // 'CGND'
    const roadCount = dv.getUint32(4, true);
    const waterCount = dv.getUint32(8, true);
    const parkCount = dv.getUint32(12, true);
    const landCount = dv.getUint32(16, true);
    let o = 28; // magic + 4 counts + 2 origins

    const roads: RoadWay[] = [];
    for (let i = 0; i < roadCount; i++) {
        const cls = dv.getUint8(o);
        const n = dv.getUint8(o + 1);
        o += 4;
        const pts = new Float32Array(n * 2);
        for (let k = 0; k < n; k++) {
            pts[k * 2] = dv.getInt16(o, true);
            pts[k * 2 + 1] = -dv.getInt16(o + 2, true); // +y north becomes -z
            o += 4;
        }
        roads.push({ cls, pts });
    }
    const readPolys = (count: number): Float32Array[] => {
        const out: Float32Array[] = [];
        for (let i = 0; i < count; i++) {
            const n = dv.getUint16(o, true);
            o += 4;
            const pts = new Float32Array(n * 2);
            for (let k = 0; k < n; k++) {
                pts[k * 2] = dv.getInt16(o, true);
                pts[k * 2 + 1] = -dv.getInt16(o + 2, true);
                o += 4;
            }
            out.push(pts);
        }
        return out;
    };
    const water = readPolys(waterCount);
    const parks = readPolys(parkCount);
    const land = readPolys(landCount);
    return { roads, water, parks, land };
}

/**
 * The ground, as its own geometry.
 *
 * It used to be two triangles prepended to the building mesh, which forced the
 * WHOLE city to be a transparent material — the horizon fade is an alpha ramp
 * and alpha needs blending. That turns off early-z for 6,500 buildings and
 * makes every one of them pay full overdraw, which measured at 89ms a frame in
 * software rendering.
 *
 * Split out, the buildings go back to being opaque and the transparent pass is
 * two triangles.
 */
function buildGroundPlane(): BufferGeometry {
    /*
     * A DISC THAT ENDS AT THE RIDGE, not an 80km plain. With a plain, every
     * line of sight that cleared a low saddle in the hills landed on fogged
     * ground and far water kilometres behind them, so the plain showed ABOVE
     * the crest and the hills read as a strip standing in front of something.
     * Now the ridge wall rises from the disc's own edge and there is nothing
     * behind it but sky. The horizon is the crest, everywhere, by construction.
     */
    const R = WORLD_RADIUS + 30;
    const N = 96;
    const pos: number[] = [];
    const nor: number[] = [];
    const srf: number[] = [];
    const sed: number[] = [];
    const hgt: number[] = [];
    const push = (x: number, z: number): void => {
        pos.push(x, -1, z);
        nor.push(0, 1, 0);
        // aSurf.y = -2 marks THE GROUND. Roofs use -1, water -3, parks -4.
        srf.push(0, -2);
        sed.push(0);
        hgt.push(0);
    };
    for (let i = 0; i < N; i++) {
        const a0 = (i / N) * Math.PI * 2;
        const a1 = ((i + 1) / N) * Math.PI * 2;
        // Counter-clockwise from above.
        push(0, 0);
        push(Math.cos(a1) * R, Math.sin(a1) * R);
        push(Math.cos(a0) * R, Math.sin(a0) * R);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
    g.setAttribute('aSurf', new BufferAttribute(new Float32Array(srf), 2));
    g.setAttribute('aSeed', new BufferAttribute(new Float32Array(sed), 1));
    g.setAttribute('aHeight', new BufferAttribute(new Float32Array(hgt), 1));
    g.computeBoundingSphere();
    return g;
}

/**
 * Per-vertex kerb directions for a polyline, MITERED.
 *
 * Each segment used to get its own quad with a normal perpendicular to that
 * segment alone. On a curve consecutive quads overlap on the inside and leave
 * a wedge on the outside, and under additive blending every overlap doubles
 * — which was the bright knot at every vertex of a bend.
 *
 * The miter at a joint is the average of the two segment normals, scaled by
 * 1/cos(theta/2) so the ribbon keeps its width through the turn. Clamped so a
 * hairpin cannot spike the miter off to infinity.
 */
function miterNormals(pts: Float32Array): Float32Array {
    const n = pts.length / 2;
    const out = new Float32Array(n * 2);
    let pnx = 0;
    let pnz = 0;
    for (let i = 0; i < n; i++) {
        let nx = 0;
        let nz = 0;
        if (i < n - 1) {
            const dx = pts[(i + 1) * 2] - pts[i * 2];
            const dz = pts[(i + 1) * 2 + 1] - pts[i * 2 + 1];
            const len = Math.hypot(dx, dz) || 1;
            nx = -dz / len;
            nz = dx / len;
        }
        if (i === 0) {
            out[0] = nx;
            out[1] = nz;
        } else if (i === n - 1) {
            out[i * 2] = pnx;
            out[i * 2 + 1] = pnz;
        } else {
            let mx = pnx + nx;
            let mz = pnz + nz;
            const ml = Math.hypot(mx, mz);
            if (ml < 1e-4) {
                // A perfect reversal; fall back to the incoming normal.
                mx = pnx;
                mz = pnz;
            } else {
                mx /= ml;
                mz /= ml;
                const cosHalf = Math.max(0.4, mx * pnx + mz * pnz);
                mx /= cosHalf;
                mz /= cosHalf;
            }
            out[i * 2] = mx;
            out[i * 2 + 1] = mz;
        }
        pnx = nx;
        pnz = nz;
    }
    return out;
}

/**
 * Road ways become ribbons: one quad per segment, extruded IN THE SHADER
 * from the centre line along the mitered kerb direction. The CPU only decides
 * the direction; the width is decided per frame so it can be clamped in
 * screen space.
 */
function buildRoads(roads: RoadWay[], tints: Look['lampTints']): BufferGeometry {
    let segs = 0;
    for (const r of roads) segs += r.pts.length / 2 - 1;

    const pos = new Float32Array(segs * 18);
    const miter = new Float32Array(segs * 12);
    const across = new Float32Array(segs * 6);
    const half = new Float32Array(segs * 6);
    const glow = new Float32Array(segs * 6);
    const tint = new Float32Array(segs * 18);

    let p = 0;
    let m = 0;
    let a = 0;
    let t = 0;
    const Y = 0.8;

    for (const r of roads) {
        const n = r.pts.length / 2;
        const hw = ROAD_WIDTH_M[r.cls] * 0.5;
        const g = ROAD_GLOW[r.cls];
        const c = tints[r.cls];
        const nrm = miterNormals(r.pts);
        for (let i = 0; i < n - 1; i++) {
            // Two triangles, each vertex carrying its own endpoint's miter.
            const order = [0, 0, 1, 0, 1, 1];
            const side = [-1, 1, 1, -1, 1, -1];
            for (let v = 0; v < 6; v++) {
                const k = i + order[v];
                pos[p] = r.pts[k * 2]; pos[p + 1] = Y; pos[p + 2] = r.pts[k * 2 + 1]; p += 3;
                miter[m] = nrm[k * 2]; miter[m + 1] = nrm[k * 2 + 1]; m += 2;
                across[a] = side[v];
                half[a] = hw;
                glow[a] = g;
                a += 1;
                tint[t] = c[0]; tint[t + 1] = c[1]; tint[t + 2] = c[2]; t += 3;
            }
        }
    }

    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setAttribute('aMiter', new BufferAttribute(miter, 2));
    geo.setAttribute('aAcross', new BufferAttribute(across, 1));
    geo.setAttribute('aHalf', new BufferAttribute(half, 1));
    geo.setAttribute('aGlow', new BufferAttribute(glow, 1));
    geo.setAttribute('aTint', new BufferAttribute(tint, 3));
    geo.computeBoundingSphere();
    return geo;
}

/** A lamp every `LAMP_SPACING_M` along both kerbs of every way. */
function buildLamps(roads: RoadWay[], tints: Look['lampTints'], scale: number): BufferGeometry {
    const pos: number[] = [];
    const tint: number[] = [];
    const glow: number[] = [];
    const Y = 6;

    for (const r of roads) {
        const n = r.pts.length / 2;
        const off = ROAD_WIDTH_M[r.cls] * 0.5 + 1.2;
        const c = tints[r.cls];
        const g = LAMP_GLOW[r.cls] * scale;
        // Stagger the first lamp per way so the grid does not beat.
        let carry = ((r.pts[0] * 7 + r.pts[1] * 13) % LAMP_SPACING_M + LAMP_SPACING_M) % LAMP_SPACING_M;
        for (let i = 0; i < n - 1; i++) {
            const x0 = r.pts[i * 2];
            const z0 = r.pts[i * 2 + 1];
            const dx = r.pts[(i + 1) * 2] - x0;
            const dz = r.pts[(i + 1) * 2 + 1] - z0;
            const len = Math.hypot(dx, dz);
            if (len < 1e-3) continue;
            const ux = dx / len;
            const uz = dz / len;
            const nx = -uz * off;
            const nz = ux * off;
            let d = carry;
            while (d < len) {
                const x = x0 + ux * d;
                const z = z0 + uz * d;
                pos.push(x + nx, Y, z + nz, x - nx, Y, z - nz);
                tint.push(c[0], c[1], c[2], c[0], c[1], c[2]);
                glow.push(g, g);
                d += LAMP_SPACING_M;
            }
            carry = d - len;
        }
    }

    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('aTint', new BufferAttribute(new Float32Array(tint), 3));
    geo.setAttribute('aGlow', new BufferAttribute(new Float32Array(glow), 1));
    geo.computeBoundingSphere();
    return geo;
}

interface Building {
    h: number;
    pts: Float32Array; // x,z pairs in metres
}

function decode(buf: ArrayBuffer, limit: number): Building[] {
    const dv = new DataView(buf);
    const count = dv.getUint32(0, true);
    let o = 12;
    const out: Building[] = [];
    const n = Math.min(count, limit);
    for (let i = 0; i < count && out.length < n; i++) {
        const h = dv.getUint16(o, true);
        const verts = dv.getUint8(o + 2);
        o += 4;
        const pts = new Float32Array(verts * 2);
        for (let v = 0; v < verts; v++) {
            pts[v * 2] = dv.getInt16(o, true);
            // The packer stores +y as north; three.js looks down -z, so north
            // is -z and the sign flips exactly here and nowhere else.
            pts[v * 2 + 1] = -dv.getInt16(o + 2, true);
            o += 4;
        }
        out.push({ h, pts });
    }
    return out;
}

/** A flat polygon on the ground: water or park, told apart by its marker. */
interface Flat {
    pts: Float32Array;
    marker: number; // aSurf.y: -3 water, -4 park, -5 land (island over water)
}

/**
 * Walls as quads, roof as a fan from the centroid; flats earcut by three's
 * own `ShapeUtils`.
 *
 * The roof fan is wrong for a genuinely concave footprint — it can web across
 * a courtyard. From a viewpoint 300m up a roof is a few pixels seen almost
 * edge-on, so this buys a correct silhouette (which is what the eye reads)
 * without triangulating 8,000 footprints. The rivers and parks are a few
 * dozen large, concave shapes seen face-on, and those DO get triangulated.
 */
function build(buildings: Building[]): BufferGeometry {
    let tris = 0;
    for (const b of buildings) {
        const n = b.pts.length / 2;
        // Walls, plus a roof fan of n triangles from the centroid (or n - 2
        // from a corner; n is the upper bound either way).
        tris += n * 2 + n;
    }

    const pos = new Float32Array(tris * 9);
    const nor = new Float32Array(tris * 9);
    const srf = new Float32Array(tris * 6);
    const sed = new Float32Array(tris * 3);
    const hgt = new Float32Array(tris * 3);

    let p = 0;
    let q = 0;
    let s = 0;

    const push = (
        x: number, y: number, z: number,
        nx: number, ny: number, nz: number,
        u: number, v: number, seed: number, height: number,
    ): void => {
        pos[p] = x; pos[p + 1] = y; pos[p + 2] = z; p += 3;
        nor[q] = nx; nor[q + 1] = ny; nor[q + 2] = nz; q += 3;
        srf[s * 2] = u; srf[s * 2 + 1] = v;
        sed[s] = seed;
        hgt[s] = height;
        s += 1;
    };

    for (let bi = 0; bi < buildings.length; bi++) {
        const b = buildings[bi];
        const n = b.pts.length / 2;
        const h = b.h;
        const seed = (bi * 0.61803398875) % 1;

        let cx = 0;
        let cz = 0;
        for (let i = 0; i < n; i++) {
            cx += b.pts[i * 2];
            cz += b.pts[i * 2 + 1];
        }
        cx /= n;
        cz /= n;

        /*
         * WINDING, then INSET. Together these are the fix for the flicker.
         *
         * City blocks share party walls, and decimating a footprint to ten
         * vertices makes it bulge a metre or two into its neighbour. The result
         * is pairs of near-coplanar walls belonging to DIFFERENT buildings,
         * each with its own window seed, fighting for the same pixels. A
         * quarter-pixel of camera drift flips which one wins, and a whole
         * window swaps pattern — which is why the difference image showed solid
         * window-sized blocks changing rather than the thin edges aliasing
         * would produce.
         *
         * Normalising the winding lets back faces be culled, which removes the
         * interior surfaces from the fight entirely. Pulling every footprint
         * half a metre toward its own centre separates what is left. Half a
         * metre is invisible on a 40m building at a kilometre and is more than
         * the depth buffer needs to make up its mind.
         */
        /*
         * WHICH WAY IS OUT. Three is right-handed with y up, so seen from
         * above, +x runs right and +z runs DOWN the screen: a ring whose
         * shoelace sum in (x, z) is NEGATIVE is the one that is
         * counter-clockwise from above, which is the winding the ground
         * plane uses and the one FrontSide keeps. The first cut normalised
         * to the positive sum, which culled every outer wall and every roof
         * and left the interior far wall of each building visible — an
         * inside-out city that a software rasteriser draws convincingly
         * enough to pass a screenshot. Verified with a gl_FrontFacing test
         * colour: red outside, green inside, everything must be red.
         */
        let area2 = 0;
        for (let i = 0; i < n; i++) {
            const j = (i + 1) % n;
            area2 += b.pts[i * 2] * b.pts[j * 2 + 1] - b.pts[j * 2] * b.pts[i * 2 + 1];
        }
        if (area2 > 0) {
            for (let i = 0, k = n - 1; i < k; i++, k--) {
                const tx = b.pts[i * 2];
                const tz = b.pts[i * 2 + 1];
                b.pts[i * 2] = b.pts[k * 2];
                b.pts[i * 2 + 1] = b.pts[k * 2 + 1];
                b.pts[k * 2] = tx;
                b.pts[k * 2 + 1] = tz;
            }
        }
        for (let i = 0; i < n; i++) {
            const dxc = b.pts[i * 2] - cx;
            const dzc = b.pts[i * 2 + 1] - cz;
            const d = Math.hypot(dxc, dzc) || 1;
            const pull = Math.min(0.5, d * 0.04) / d;
            b.pts[i * 2] -= dxc * pull;
            b.pts[i * 2 + 1] -= dzc * pull;
        }

        // ---- walls ----
        let run = 0; // metres travelled around the footprint, so the window
                     // grid is continuous around corners instead of restarting
        for (let i = 0; i < n; i++) {
            const j = (i + 1) % n;
            const x0 = b.pts[i * 2];
            const z0 = b.pts[i * 2 + 1];
            const x1 = b.pts[j * 2];
            const z1 = b.pts[j * 2 + 1];
            const dx = x1 - x0;
            const dz = z1 - z0;
            const len = Math.hypot(dx, dz) || 1;
            // Outward, for a ring that is counter-clockwise from above.
            const nx = -dz / len;
            const nz = dx / len;
            const u0 = run;
            const u1 = run + len;
            run = u1;

            push(x0, 0, z0, nx, 0, nz, u0, 0, seed, h);
            push(x1, 0, z1, nx, 0, nz, u1, 0, seed, h);
            push(x1, h, z1, nx, 0, nz, u1, h, seed, h);

            push(x0, 0, z0, nx, 0, nz, u0, 0, seed, h);
            push(x1, h, z1, nx, 0, nz, u1, h, seed, h);
            push(x0, h, z0, nx, 0, nz, u0, h, seed, h);
        }

        /* ---- roof ----
         *
         * aSurf on a roof vertex is (distance in from the rim, -1). The rim
         * itself is zero; a centre vertex carries the footprint's inradius,
         * and the interpolation between them is a distance-to-edge good
         * enough for the crown light to fall off inward — see the fragment
         * shader. The centre vertex exists only when the footprint is
         * STAR-SHAPED from its centroid — every edge faces the centroid from
         * its inner side — because that is exactly when a fan from the
         * centroid is a valid roof. Convexity is the wrong test: of the 69
         * towers over 160m (the only ones with crowns) 8 are strictly convex
         * and 49 are star-shaped, the rest having a setback or notch that
         * puts the centroid in a courtyard. Those keep the fan from a corner
         * and a flat rim value.
         */
        let shoelace = 0;
        for (let i = 0; i < n; i++) {
            const j = (i + 1) % n;
            shoelace += b.pts[i * 2] * b.pts[j * 2 + 1] - b.pts[j * 2] * b.pts[i * 2 + 1];
        }
        const inside = Math.sign(shoelace);
        let star = inside !== 0;
        let inradius = Infinity;
        for (let i = 0; i < n && star; i++) {
            const j = (i + 1) % n;
            const ax = b.pts[i * 2];
            const az = b.pts[i * 2 + 1];
            const ex = b.pts[j * 2] - ax;
            const ez = b.pts[j * 2 + 1] - az;
            const cross = ex * (cz - az) - ez * (cx - ax);
            if (Math.sign(cross) !== inside) star = false;
            // Distance from the centroid to the edge SEGMENT, for the rim
            // value at the centre.
            const len2 = ex * ex + ez * ez || 1;
            const t = Math.max(0, Math.min(1, ((cx - ax) * ex + (cz - az) * ez) / len2));
            const d = Math.hypot(cx - (ax + ex * t), cz - (az + ez * t));
            if (d < inradius) inradius = d;
        }
        if (star) {
            for (let i = 0; i < n; i++) {
                const j = (i + 1) % n;
                push(cx, h, cz, 0, 1, 0, inradius, -1, seed, h);
                push(b.pts[i * 2], h, b.pts[i * 2 + 1], 0, 1, 0, 0, -1, seed, h);
                push(b.pts[j * 2], h, b.pts[j * 2 + 1], 0, 1, 0, 0, -1, seed, h);
            }
        } else {
            // No centre vertex, so no gradient: a flat "some way in from the
            // rim" value, rather than zero, which would floodlight the whole
            // roof at rim brightness.
            for (let i = 1; i < n - 1; i++) {
                const ax = b.pts[0];
                const az = b.pts[1];
                const bx = b.pts[i * 2];
                const bz = b.pts[i * 2 + 1];
                const dx2 = b.pts[(i + 1) * 2];
                const dz2 = b.pts[(i + 1) * 2 + 1];
                push(ax, h, az, 0, 1, 0, 8, -1, seed, h);
                push(bx, h, bz, 0, 1, 0, 8, -1, seed, h);
                push(dx2, h, dz2, 0, 1, 0, 8, -1, seed, h);
            }
        }
    }

    // The buffers were sized for the upper bound; a concave roof used two
    // triangles fewer, so trim to what was written rather than upload
    // zero-area triangles at the origin.
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos.subarray(0, p), 3));
    g.setAttribute('normal', new BufferAttribute(nor.subarray(0, q), 3));
    g.setAttribute('aSurf', new BufferAttribute(srf.subarray(0, s * 2), 2));
    g.setAttribute('aSeed', new BufferAttribute(sed.subarray(0, s), 1));
    g.setAttribute('aHeight', new BufferAttribute(hgt.subarray(0, s), 1));
    g.computeBoundingSphere();
    return g;
}

/**
 * Water, islands and parks as their own mesh, earcut by three's `ShapeUtils`.
 *
 * Their own mesh, not part of the buildings, because the reflection pass
 * must not see them: a mirrored water plane sits between the mirrored camera
 * and the mirrored city and would hide all of it.
 */
function buildFlats(flats: Flat[]): BufferGeometry {
    const flatTris: number[][][] = [];
    let tris = 0;
    for (const f of flats) {
        const contour = ringToVectors(f.pts);
        const t = contour.length >= 3 ? ShapeUtils.triangulateShape(contour, []) : [];
        flatTris.push(t);
        tris += t.length;
    }
    const pos = new Float32Array(tris * 9);
    const nor = new Float32Array(tris * 9);
    const srf = new Float32Array(tris * 6);
    const sed = new Float32Array(tris * 3);
    const hgt = new Float32Array(tris * 3);
    let v = 0;
    const push = (x: number, y: number, z: number, marker: number): void => {
        pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z;
        nor[v * 3] = 0; nor[v * 3 + 1] = 1; nor[v * 3 + 2] = 0;
        srf[v * 2] = 0; srf[v * 2 + 1] = marker;
        sed[v] = 0;
        hgt[v] = 0;
        v += 1;
    };
    // Stacked a hair apart above the ground plane (-1) and below the road
    // ribbons (0.8): water lowest, islands over it, parks over those.
    for (let fi = 0; fi < flats.length; fi++) {
        const f = flats[fi];
        const y = f.marker === -3 ? 0.2 : f.marker === -5 ? 0.4 : 0.6;
        for (const [i0, i1, i2] of flatTris[fi]) {
            // Counter-clockwise seen from above, so FrontSide keeps them.
            const ax = f.pts[i0 * 2]; const az = f.pts[i0 * 2 + 1];
            const bx = f.pts[i1 * 2]; const bz = f.pts[i1 * 2 + 1];
            const cx = f.pts[i2 * 2]; const cz = f.pts[i2 * 2 + 1];
            const cross = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
            push(ax, y, az, f.marker);
            if (cross > 0) {
                push(cx, y, cz, f.marker);
                push(bx, y, bz, f.marker);
            } else {
                push(bx, y, bz, f.marker);
                push(cx, y, cz, f.marker);
            }
        }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('normal', new BufferAttribute(nor, 3));
    g.setAttribute('aSurf', new BufferAttribute(srf, 2));
    g.setAttribute('aSeed', new BufferAttribute(sed, 1));
    g.setAttribute('aHeight', new BufferAttribute(hgt, 1));
    g.computeBoundingSphere();
    return g;
}

/**
 * THE RIDGE: low hills around the horizon.
 *
 * A ring of vertical quads, eight to ten kilometres from the origin, whose
 * height varies smoothly around the compass. New Jersey's Palisades to the
 * west are real and about 100m; the rest is the low roll of Long Island and
 * the Bronx, invented at the same scale. It exists so the land ENDS somewhere
 * the eye can see instead of dissolving.
 */
function buildRidge(R: number, scale: number, marker: number, phase: number): BufferGeometry {
    // One segment per ~15m of arc, so the crest can carry tree-scale jags.
    const N = 3400;
    let seed = 90210;
    const rnd = (): number => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const pos: number[] = [];
    const nor: number[] = [];
    const srf: number[] = [];
    const sed: number[] = [];
    const hgt: number[] = [];
    const h = (a: number): number => {
        // Ridgelines are made of peaks, not sine waves: |sin| folds each
        // wave into a crest with a sharp top. Three octaves, and a western
        // rise for the Palisades.
        const t = a + phase;
        let v = 60
            + 150 * Math.abs(Math.sin(t * 2.5 + 1.3))
            + 90 * Math.abs(Math.sin(t * 6.0 + 0.4))
            + 40 * Math.abs(Math.sin(t * 15.0 + 2.1))
            + 25 * Math.sin(t * 31.0);
        const west = Math.cos(a - Math.PI); // +1 due west (-x)
        v += 140 * Math.max(0, west) * Math.max(0, west);
        return Math.max(60, v * scale);
    };
    // Each column carries its own crest height in aHeight, so the fragment
    // shader knows how far up the wall it is and can chew the top edge.
    const push = (x: number, y: number, z: number, crest: number): void => {
        pos.push(x, y, z);
        nor.push(0, 1, 0);
        srf.push(0, marker);
        sed.push(0);
        hgt.push(crest);
    };
    /*
     * A FORESTED RIDGE IS ROUGH AT EVERY SCALE, BUT SMOOTHLY. The first
     * attempt gave each vertex its own spike and hashed the top edge per
     * pixel; that is static, not trees. This is value noise — random
     * heights at fixed intervals, smoothly interpolated — in three octaves
     * (about 400m, 130m and 45m of arc, at 40m, 18m and 8m), added to the
     * mountain profile. At eight kilometres the finest octave is a few
     * pixels: enough to read as canopy, not enough to read as teeth.
     */
    const table = new Float32Array(4096);
    for (let i = 0; i < table.length; i++) table[i] = rnd();
    const vnoise = (x: number, period: number): number => {
        const t = x / period;
        const i0 = Math.floor(t);
        const f = t - i0;
        const u = f * f * (3 - 2 * f);
        const a0 = table[((i0 % 4096) + 4096) % 4096];
        const a1 = table[(((i0 + 1) % 4096) + 4096) % 4096];
        return a0 + (a1 - a0) * u;
    };
    const arc = 2 * Math.PI * R;
    let prevH = 0;
    for (let i = 0; i <= N; i++) {
        const a = (i / N) * Math.PI * 2;
        const x = (i / N) * arc;
        const rough = 40 * vnoise(x, 400) + 18 * vnoise(x + 7000, 130) + 8 * vnoise(x + 91000, 45);
        const hi = h(a) + rough;
        if (i === 0) { prevH = hi; continue; }
        const a0 = ((i - 1) / N) * Math.PI * 2;
        const x0 = Math.cos(a0) * R, z0 = Math.sin(a0) * R;
        const x1 = Math.cos(a) * R, z1 = Math.sin(a) * R;
        push(x0, -5, z0, prevH); push(x1, -5, z1, hi); push(x1, hi, z1, hi);
        push(x0, -5, z0, prevH); push(x1, hi, z1, hi); push(x0, prevH, z0, prevH);
        prevH = hi;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
    g.setAttribute('aSurf', new BufferAttribute(new Float32Array(srf), 2));
    g.setAttribute('aSeed', new BufferAttribute(new Float32Array(sed), 1));
    g.setAttribute('aHeight', new BufferAttribute(new Float32Array(hgt), 1));
    g.computeBoundingSphere();
    return g;
}

/** Point-in-polygon on a packed x,z ring. */
function inRing(x: number, z: number, pts: Float32Array): boolean {
    let inside = false;
    const n = pts.length / 2;
    for (let i = 0, j = n - 1; i < n; j = i++) {
        const xi = pts[i * 2], zi = pts[i * 2 + 1];
        const xj = pts[j * 2], zj = pts[j * 2 + 1];
        if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    }
    return inside;
}

/**
 * FAR LIGHTS: the suburbs. A few thousand dim warm points scattered over the
 * land between the city and the ridge, never on water, thinning with
 * distance. From midtown at night the boroughs are exactly this — a floor of
 * scattered lights under the haze — and without them the plain past the
 * skyline was a dark void with a hard edge.
 */
function buildFarLights(water: Float32Array[], cityHalf: Vector2): BufferGeometry {
    const pos: number[] = [];
    const tint: number[] = [];
    const glow: number[] = [];
    let seed = 8675309;
    const rnd = (): number => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    let placed = 0;
    let tries = 0;
    while (placed < 4200 && tries++ < 60000) {
        const r = 2600 + rnd() * 6000;
        const a = rnd() * Math.PI * 2;
        // Thin with distance.
        if (rnd() > 1.0 - (r - 2600) / 8000) continue;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        // Not inside the built box, where real buildings stand.
        if (Math.abs(x) < cityHalf.x && Math.abs(z) < cityHalf.y) continue;
        let wet = false;
        for (const w of water) {
            if (inRing(x, z, w)) { wet = true; break; }
        }
        if (wet) continue;
        pos.push(x, 4, z);
        const warm = rnd();
        tint.push(1.0, 0.72 + 0.2 * warm, 0.42 + 0.4 * warm);
        glow.push(0.35 + rnd() * 0.5);
        placed++;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('aTint', new BufferAttribute(new Float32Array(tint), 3));
    g.setAttribute('aGlow', new BufferAttribute(new Float32Array(glow), 1));
    g.computeBoundingSphere();
    return g;
}

/**
 * FAR BLOCKS: the boroughs. Low boxes, eight to thirty metres, on an 80m grid
 * between the built data and the hills, never on water. Up close a hashed
 * city reads as a pattern and was rejected for the near field; three to
 * eight kilometres out, under the haze, it is exactly what Queens looks like
 * — a textured floor of small lit shapes — and the flat plain it replaces
 * was the single thing that made the far ground look like a tabletop.
 */
function buildFarBlocks(water: Float32Array[], cityHalf: Vector2): Building[] {
    const out: Building[] = [];
    let seed = 424242;
    const rnd = (): number => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const CELL = 80;
    const RMIN = 2400;
    const RMAX = WORLD_RADIUS - 150;
    for (let gx = -RMAX; gx < RMAX; gx += CELL) {
        for (let gz = -RMAX; gz < RMAX; gz += CELL) {
            const cx = gx + CELL * 0.5;
            const cz = gz + CELL * 0.5;
            const r = Math.hypot(cx, cz);
            if (r < RMIN || r > RMAX) continue;
            if (Math.abs(cx) < cityHalf.x + 60 && Math.abs(cz) < cityHalf.y + 60) continue;
            // Thin with distance, and leave street gaps.
            if (rnd() > 0.62 - 0.25 * ((r - RMIN) / (RMAX - RMIN))) continue;
            let wet = false;
            for (const w of water) {
                if (inRing(cx, cz, w)) { wet = true; break; }
            }
            if (wet) continue;
            const w = 16 + rnd() * 30;
            const d = 16 + rnd() * 30;
            const ox = cx + (rnd() - 0.5) * (CELL - w);
            const oz = cz + (rnd() - 0.5) * (CELL - d);
            const h = 8 + rnd() * rnd() * 26;
            out.push({
                h,
                pts: new Float32Array([ox - w / 2, oz - d / 2, ox + w / 2, oz - d / 2, ox + w / 2, oz + d / 2, ox - w / 2, oz + d / 2]),
            });
        }
    }
    return out;
}

const FAR_VERT = /* glsl */ `
precision highp float;

in vec3  aTint;
in float aGlow;

uniform float uFogDensity;

out vec3  vTint;
out float vFade;

void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float dist = max(-mv.z, 1.0);
    // Far lights live in the haze; they fade slower than street lamps and
    // are gone at the ridge.
    vFade = aGlow * exp(-dist * uFogDensity * 0.30) * (1.0 - smoothstep(8000.0, 10500.0, dist));
    vTint = aTint;
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(4200.0 / dist, 1.4, 4.0);
}`;

/**
 * THE GLOW ABOVE THE HILLS, as geometry.
 *
 * Light pollution is a volume of lit air over the city, brightest low and
 * thinning with height, and from inside it the far sky just above the
 * horizon is the brightest part. Drawn as a tall, faint, additive wall just
 * behind the ridge, fading with height: the hills occlude its foot, so the
 * glow begins exactly at the crest in perspective, follows every saddle and
 * peak, and turns with the camera. A screen-space band could do none of
 * that, and looked like a filter over the stars.
 */
function buildSkyGlow(R: number, top: number): BufferGeometry {
    const N = 96;
    const pos: number[] = [];
    const uvs: number[] = [];
    for (let i = 0; i < N; i++) {
        const a0 = (i / N) * Math.PI * 2;
        const a1 = ((i + 1) / N) * Math.PI * 2;
        const x0 = Math.cos(a0) * R, z0 = Math.sin(a0) * R;
        const x1 = Math.cos(a1) * R, z1 = Math.sin(a1) * R;
        pos.push(x0, 0, z0, x1, 0, z1, x1, top, z1, x0, 0, z0, x1, top, z1, x0, top, z0);
        uvs.push(0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
    g.computeBoundingSphere();
    return g;
}

const GLOW_VERT = /* glsl */ `
precision highp float;
out float vUp;
void main() {
    vUp = uv.y;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const GLOW_FRAG = /* glsl */ `
precision highp float;
in float vUp;
out vec4 outColor;
uniform float uDay;
uniform vec3 uGlow;
void main() {
    // Dense at the ground, gone by the top: the profile of lit air.
    float a = exp(-vUp * 4.5) * (1.0 - vUp) * (1.0 - uDay);
    outColor = vec4(uGlow * a, a);
}`;

/** A packed ring as Vector2s, with a duplicated closing point dropped. */
function ringToVectors(pts: Float32Array): Vector2[] {
    const n = pts.length / 2;
    const out: Vector2[] = [];
    for (let i = 0; i < n; i++) {
        if (i === n - 1 && pts[0] === pts[i * 2] && pts[1] === pts[i * 2 + 1]) break;
        out.push(new Vector2(pts[i * 2], pts[i * 2 + 1]));
    }
    return out;
}

/** One red beacon on every roof above `BEACON_MIN_H`. */
/**
 * STREET TREES. A canopy every twenty-odd metres down both sides of every
 * street, as point sprites: a green disc lit from the sun's side. Daytime
 * only — at night they are dark against dark and would only cost fill.
 */
const TREE_SPACING_M = 23;

const TREE_VERT = /* glsl */ `
precision highp float;

in vec3  aTint;
in float aSize;

uniform float uFogDensity;
uniform float uDay;

out vec3  vTint;
out float vFade;

void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float dist = max(-mv.z, 1.0);
    vFade = uDay * (1.0 - smoothstep(1500.0, 3200.0, dist)) * (1.0 - (1.0 - exp(-dist * uFogDensity * 0.13)) * 0.6);
    vTint = aTint;
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(4200.0 * aSize / dist, 1.5, 11.0);
}`;

const TREE_FRAG = /* glsl */ `
precision highp float;

in vec3  vTint;
in float vFade;
out vec4 outColor;

void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float d = length(p);
    if (d > 1.0 || vFade < 0.01) discard;
    // Lit from the upper left, shadowed lower right: a round canopy.
    float shade = 0.72 + 0.45 * clamp(0.5 - 0.5 * (p.x + p.y), 0.0, 1.0);
    float a = (1.0 - smoothstep(0.72, 1.0, d)) * vFade;
    outColor = vec4(vTint * shade, a);
}`;

function buildTrees(roads: RoadWay[]): BufferGeometry {
    const pos: number[] = [];
    const tint: number[] = [];
    const size: number[] = [];
    const Y = 7;
    let seed = 9001;
    const rnd = (): number => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
    };

    for (const r of roads) {
        // Not on the widest roads: an expressway has no trees on it.
        if (r.cls < 1) continue;
        const n = r.pts.length / 2;
        const off = ROAD_WIDTH_M[r.cls] * 0.5 + 4.5;
        let carry = ((r.pts[0] * 5 + r.pts[1] * 11) % TREE_SPACING_M + TREE_SPACING_M) % TREE_SPACING_M;
        for (let i = 0; i < n - 1; i++) {
            const x0 = r.pts[i * 2];
            const z0 = r.pts[i * 2 + 1];
            const dx = r.pts[(i + 1) * 2] - x0;
            const dz = r.pts[(i + 1) * 2 + 1] - z0;
            const len = Math.hypot(dx, dz);
            if (len < 1e-3) continue;
            const ux = dx / len;
            const uz = dz / len;
            const nx = -uz * off;
            const nz = ux * off;
            let d = carry;
            while (d < len) {
                const x = x0 + ux * d;
                const z = z0 + uz * d;
                for (const side of [1, -1]) {
                    // Gaps: not every slot has a tree, and no two greens match.
                    if (rnd() < 0.35) continue;
                    const g = 0.75 + rnd() * 0.5;
                    pos.push(x + nx * side + (rnd() - 0.5) * 3, Y, z + nz * side + (rnd() - 0.5) * 3);
                    tint.push(0.16 * g, 0.34 * g, 0.12 * g);
                    size.push(0.7 + rnd() * 0.7);
                }
                d += TREE_SPACING_M;
            }
            carry = d - len;
        }
    }

    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('aTint', new BufferAttribute(new Float32Array(tint), 3));
    geo.setAttribute('aSize', new BufferAttribute(new Float32Array(size), 1));
    geo.computeBoundingSphere();
    return geo;
}

/**
 * BIRDS. Point sprites drawing a flapping chevron in silhouette — the
 * oldest trick for a distant bird, and at a few pixels the only one that
 * reads. Daytime only.
 */
const BIRD_VERT = /* glsl */ `
precision highp float;

in float aPhase;
uniform float uDay;

out float vPhase;
out float vFade;

void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float dist = max(-mv.z, 1.0);
    vPhase = aPhase;
    vFade = uDay * (1.0 - smoothstep(4500.0, 7000.0, dist));
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(19000.0 / dist, 4.0, 18.0);
}`;

const BIRD_FRAG = /* glsl */ `
precision highp float;

in float vPhase;
in float vFade;
uniform float uTime;
out vec4 outColor;

void main() {
    if (vFade < 0.01) discard;
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    // Wings: a chevron whose angle beats between a shallow V and a deep one.
    float flap = 0.15 + 0.55 * (0.5 + 0.5 * sin(uTime * 7.0 + vPhase));
    float wing = flap * abs(p.x) - 0.12;
    float d = abs(p.y - wing);
    float a = (1.0 - smoothstep(0.10, 0.24, d)) * (1.0 - smoothstep(0.80, 0.95, abs(p.x))) * vFade * 0.85;
    if (a < 0.01) discard;
    outColor = vec4(vec3(0.10, 0.11, 0.14) * a, a);
}`;

function buildBeacons(buildings: Building[]): BufferGeometry {
    const pos: number[] = [];
    const phase: number[] = [];
    for (let bi = 0; bi < buildings.length; bi++) {
        const b = buildings[bi];
        if (b.h < BEACON_MIN_H) continue;
        const n = b.pts.length / 2;
        let cx = 0;
        let cz = 0;
        for (let i = 0; i < n; i++) {
            cx += b.pts[i * 2];
            cz += b.pts[i * 2 + 1];
        }
        pos.push(cx / n, b.h + 3, cz / n);
        phase.push((bi * 0.7548776662) % 1);
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('aPhase', new BufferAttribute(new Float32Array(phase), 1));
    geo.computeBoundingSphere();
    return geo;
}

/**
 * The data, fetched once per session. The city is torn down when the visitor
 * leaves the landing page and rebuilt when they return; the 400 kB of
 * footprints and roads does not need to cross the network again for that.
 */
const cityData = new Map<string, Promise<{ buf: ArrayBuffer; groundBuf: ArrayBuffer | null } | null>>();

function loadCityData(base: string): Promise<{ buf: ArrayBuffer; groundBuf: ArrayBuffer | null } | null> {
    let p = cityData.get(base);
    if (!p) {
        p = (async () => {
            try {
                const [cityRes, groundRes] = await Promise.all([
                    fetch(`${base}/city.bin`),
                    fetch(`${base}/city-ground.bin`),
                ]);
                if (!cityRes.ok) return null;
                const buf = await cityRes.arrayBuffer();
                // The roads are an enhancement, not a requirement: a skyline
                // with no street map is still a skyline.
                const groundBuf = groundRes.ok ? await groundRes.arrayBuffer() : null;
                return { buf, groundBuf };
            } catch {
                return null;
            }
        })();
        cityData.set(base, p);
        // A failed fetch is not cached: the next visit tries again.
        void p.then(v => { if (!v) cityData.delete(base); });
    }
    return p;
}

export async function startCity(
    canvas: HTMLCanvasElement,
    opts: CityOptions,
): Promise<CityHandle | null> {
    const base = opts.base ?? '/sky';

    const data = await loadCityData(base);
    if (!data) return null;
    const { buf, groundBuf } = data;

    let renderer: WebGLRenderer;
    try {
        renderer = new WebGLRenderer({
            canvas,
            alpha: true,
            antialias: true,
            powerPreference: 'low-power',
            // As the star field's context (star-field.ts): a software-only
            // GL would hold the page's main thread, so no city there. Three
            // throws when the context is refused, and the sky stands alone.
            failIfMajorPerformanceCaveat: true,
        });
    } catch {
        return null;
    }
    // Transparent: the star field is a separate canvas underneath, and
    // everything above the skyline has to be sky.
    renderer.setClearAlpha(0);

    const scene = new Scene();
    const camera = new PerspectiveCamera(FOV_Y, 1, 10, 12000);
    camera.position.set(0, EYE_HEIGHT, EYE_SOUTH);
    camera.rotation.order = 'YXZ';

    const decoded = decode(buf, opts.limit ?? 6500);
    const ground = groundBuf ? decodeGround(groundBuf) : null;

    /*
     * `?city=flat` bypasses the pipeline and draws the scene straight to the
     * canvas, tonemapped by nothing — a bisect switch. `?city=look:<name>`
     * picks a palette from LOOKS. Read once at boot.
     */
    const flag = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('city') ?? '' : '';
    const flat = flag === 'flat' || flag.includes('flat');
    const wantStats = flag.includes('stats');
    const look = LOOKS[flag.startsWith('look:') ? flag.slice(5) : 'heavy'] ?? LOOKS['heavy'];

    const windows = windowTexture();
    windows.anisotropy = renderer.capabilities.getMaxAnisotropy();

    // Day/night mix, ONE object shared by every material and the composite:
    // the target flips at once, the value follows over about a second.
    const dayU = { value: opts.day ? 1 : 0 };
    let dayTarget = dayU.value;

    const material = new ShaderMaterial({
        /*
         * GLSL3, and not for style.
         *
         * The road antialiasing is built on `fwidth`, which is core in GLSL
         * ES 3.00 and merely an extension in 1.00. Under the 1.00 path it can
         * resolve to zero instead of failing, and a zero derivative turns every
         * `smoothstep(a - w, a + w, x)` back into the hard `step` it replaced —
         * so the antialiasing silently does nothing and the shimmer comes back
         * with no error anywhere to explain it. Pinning the version makes the
         * derivative real.
         */
        glslVersion: GLSL3,
        vertexShader: VERT,
        fragmentShader: FRAG,
        // Front faces only, now that winding is normalised above. Back faces
        // were half the fill and every one of them was a surface competing for
        // depth with the building behind it.
        /*
         * BOTH SIDES. The winding is normalised, but the footprints are OSM
         * rings decimated to ten vertices, and a few of those come out
         * self-intersecting: part of the ring is clockwise and part is not,
         * so a wall or two winds inward and vanishes from the angles that
         * see it — which, with a camera you can turn, is some angle. Drawing
         * both sides costs a little overdraw on the far side of each box and
         * makes the silhouette correct from everywhere. The 0.5m inset keeps
         * a back face and the neighbour's front face from fighting for depth.
         */
        side: DoubleSide,
        // OPAQUE. Buildings never fade — only the ground does, and the ground
        // is a separate mesh. Opaque means early-z, which means a building
        // behind another building costs nothing to shade.
        transparent: false,
        depthWrite: true,
        uniforms: {
            uWindows: { value: windows },
            uTileM: { value: WINDOW_TILE_M },
            uFog: { value: look.fog },
            uFogDensity: { value: look.fogDensity },
            uFades: { value: 0 },
            uTempShift: { value: look.tempShift },
            uLitScale: { value: look.litScale },
            uLitCut: { value: look.litCut },
            uWorldRadius: { value: WORLD_RADIUS },
            uCrownA: { value: look.crownA },
            uCrownB: { value: look.crownB },
            uDay: dayU,
        },
    });

    const flats: Flat[] = [];
    if (ground) {
        for (const w of ground.water) flats.push({ pts: w, marker: -3 });
        for (const l of ground.land) flats.push({ pts: l, marker: -5 });
        for (const p of ground.parks) flats.push({ pts: p, marker: -4 });
    }

    const geometry = build(decoded);
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = 0;
    scene.add(mesh);

    /*
     * LAYER 1 IS THE GROUND, and the reflection camera cannot see it.
     *
     * The water reflects the city by rendering the scene again from a camera
     * mirrored through the water plane. From down there the ground plane and
     * the flats are a ceiling over everything, so they live on their own
     * layer and only the main camera looks at it.
     */
    const GROUND_LAYER = 1;
    camera.layers.enable(GROUND_LAYER);

    // Same shader, same uniforms; only the blend state differs.
    const groundMat = material.clone();
    groundMat.transparent = true;
    groundMat.depthWrite = true;
    groundMat.uniforms['uFades'].value = 1;
    // clone() copies uniforms; the day mix must stay ONE object.
    groundMat.uniforms['uDay'] = dayU;
    const groundMesh = new Mesh(buildGroundPlane(), groundMat);
    groundMesh.renderOrder = 0;
    groundMesh.layers.set(GROUND_LAYER);
    scene.add(groundMesh);

    /* ---- water, islands, parks, and the mirror they need ---- */
    const reflRT = new WebGLRenderTarget(2, 2, {
        type: HalfFloatType,
        format: RGBAFormat,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        wrapS: ClampToEdgeWrapping,
        wrapT: ClampToEdgeWrapping,
        generateMipmaps: false,
        depthBuffer: true,
    });
    const viewport = new Vector2(1, 1);
    const time = { value: 0 };
    const blinkU = { value: opts.animate ? 1 : 0 };
    // The LED glass and the bulbs animate on the walls too.
    material.uniforms['uTime'] = time;
    groundMat.uniforms['uTime'] = time;
    // The water's own material: the same shader with the reflection compiled
    // in. A separate material, and a `#define`, so the building draw during
    // the reflection pass never has the reflection target bound as a texture
    // while rendering into it, which WebGL refuses as a feedback loop.
    const flatMat = material.clone();
    flatMat.defines = { WATER_REFLECTION: 1 };
    flatMat.uniforms['uRefl'] = { value: reflRT.texture };
    flatMat.uniforms['uViewport'] = { value: viewport };
    flatMat.uniforms['uTime'] = time;
    flatMat.uniforms['uDay'] = dayU;
    const flatMesh = new Mesh(buildFlats(flats), flatMat);
    flatMesh.renderOrder = 0;
    flatMesh.layers.set(GROUND_LAYER);
    scene.add(flatMesh);

    // The horizon: one ridge, far out. A nearer line of foothills was tried
    // and read as landscape standing in the middle of the city.
    const ridgeMesh = new Mesh(buildRidge(WORLD_RADIUS, 1.7, -7, 0), flatMat);
    ridgeMesh.renderOrder = 0;
    ridgeMesh.layers.set(GROUND_LAYER);
    scene.add(ridgeMesh);

    const glowMat = new ShaderMaterial({
        glslVersion: GLSL3,
        vertexShader: GLOW_VERT,
        fragmentShader: GLOW_FRAG,
        transparent: true,
        depthTest: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
        uniforms: { uGlow: { value: look.haze.map(c => c * 1.6) }, uDay: dayU },
    });
    const skyGlow = new Mesh(buildSkyGlow(WORLD_RADIUS + 80, 2600), glowMat);
    skyGlow.renderOrder = 1;
    scene.add(skyGlow);

    let cityHalfX = 1;
    let cityHalfZ = 1;
    for (const b of decoded) {
        for (let i = 0; i < b.pts.length; i += 2) {
            cityHalfX = Math.max(cityHalfX, Math.abs(b.pts[i]));
            cityHalfZ = Math.max(cityHalfZ, Math.abs(b.pts[i + 1]));
        }
    }
    const farMat = new ShaderMaterial({
        glslVersion: GLSL3,
        vertexShader: FAR_VERT,
        fragmentShader: LAMP_FRAG,
        transparent: true,
        depthTest: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uFogDensity: { value: look.fogDensity }, uDay: dayU },
    });
    const farGeo = buildFarLights(ground ? ground.water : [], new Vector2(cityHalfX, cityHalfZ));
    // The boroughs, on the building material so their few windows glow and
    // the water reflects them (layer 0).
    const farBlocks = new Mesh(build(buildFarBlocks(ground ? ground.water : [], new Vector2(cityHalfX, cityHalfZ))), material);
    farBlocks.renderOrder = 0;
    scene.add(farBlocks);
    const farLights = new Points(farGeo, farMat);
    farLights.renderOrder = 2;
    farLights.layers.set(GROUND_LAYER);
    scene.add(farLights);

    const reflCam = new PerspectiveCamera(FOV_Y, 1, 10, 12000);
    reflCam.matrixAutoUpdate = false;
    reflCam.matrixWorldAutoUpdate = false;
    const MIRROR = new Matrix4().makeScale(1, -1, 1);
    const renderReflection = (): void => {
        camera.updateMatrixWorld();
        reflCam.matrixWorld.multiplyMatrices(MIRROR, camera.matrixWorld);
        reflCam.matrixWorldInverse.copy(reflCam.matrixWorld).invert();
        reflCam.projectionMatrix.copy(camera.projectionMatrix);
        reflCam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
        renderer.autoClear = false;
        renderer.setRenderTarget(reflRT);
        renderer.clear();
        renderer.render(scene, reflCam);
        renderer.setRenderTarget(null);
    };

    /*
     * DRAWN AFTER THE CITY, and this is load-bearing.
     *
     * Roads, lamps, beacons and cars are depthWrite:false — a glow lying on
     * tarmac must not punch a hole in what is behind it. But three.js sorts
     * the transparent pass by distance, so the ground plane (which DOES write
     * depth) could land after them and paint straight over the top. Both
     * layers were rendering perfectly and being covered a frame later, which
     * looks exactly like not rendering at all.
     *
     * renderOrder is checked before distance, so this pins the sequence:
     * city 0, roads 1, lamps 2, beacons 3, traffic 4.
     */
    const disposables: { dispose(): void }[] = [geometry, material, groundMat, groundMesh.geometry, windows, flatMat, flatMesh.geometry, reflRT, ridgeMesh.geometry, skyGlow.geometry, glowMat, farGeo, farMat, farBlocks.geometry];

    /* ---- roads ---- */
    const pxScale = { value: 0 };
    if (ground && ground.roads.length) {
        const roadMat = new ShaderMaterial({
            glslVersion: GLSL3,
            vertexShader: ROAD_VERT,
            fragmentShader: ROAD_FRAG,
            transparent: true,
            depthTest: true,
            // Flat on the ground and additive: a lit road adds light to the
            // asphalt, it does not replace what is behind it.
            depthWrite: false,
            // A mirrored camera flips winding; a road must reflect too.
            side: DoubleSide,
            blending: AdditiveBlending,
            uniforms: {
                uFogDensity: { value: look.fogDensity },
                uPxScale: pxScale,
                uDay: dayU,
            },
        });
        const roadGeo = buildRoads(ground.roads, look.lampTints);
        const roadMesh = new Mesh(roadGeo, roadMat);
        roadMesh.renderOrder = 1;
        scene.add(roadMesh);
        disposables.push(roadGeo, roadMat);

        const lampMat = new ShaderMaterial({
            glslVersion: GLSL3,
            vertexShader: LAMP_VERT,
            fragmentShader: LAMP_FRAG,
            transparent: true,
            depthTest: true,
            depthWrite: false,
            blending: AdditiveBlending,
            uniforms: { uFogDensity: { value: look.fogDensity }, uDay: dayU },
        });
        const lampGeo = buildLamps(ground.roads, look.lampTints, look.lampScale);
        const lamps = new Points(lampGeo, lampMat);
        lamps.renderOrder = 2;
        scene.add(lamps);
        disposables.push(lampGeo, lampMat);
    }

    /* ---- beacons ---- */
    const beaconMat = new ShaderMaterial({
        glslVersion: GLSL3,
        vertexShader: BEACON_VERT,
        fragmentShader: BEACON_FRAG,
        transparent: true,
        depthTest: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: {
            uTime: time,
            uBlink: blinkU,
            uFogDensity: { value: look.fogDensity },
            uDay: dayU,
        },
    });
    const beaconGeo = buildBeacons(decoded);
    const beacons = new Points(beaconGeo, beaconMat);
    beacons.renderOrder = 3;
    scene.add(beacons);
    disposables.push(beaconGeo, beaconMat);

    /* ---- street trees (day) ---- */
    if (ground) {
        const treeMat = new ShaderMaterial({
            glslVersion: GLSL3,
            vertexShader: TREE_VERT,
            fragmentShader: TREE_FRAG,
            transparent: true,
            depthTest: true,
            depthWrite: false,
            uniforms: { uFogDensity: { value: look.fogDensity }, uDay: dayU },
        });
        const treeGeo = buildTrees(ground.roads);
        const trees = new Points(treeGeo, treeMat);
        trees.renderOrder = 2;
        scene.add(trees);
        disposables.push(treeGeo, treeMat);
    }

    /* ---- birds (day) ---- */
    const BIRDS = 26;
    const birdPos = new Float32Array(BIRDS * 3);
    const birdPhase = new Float32Array(BIRDS);
    for (let i = 0; i < BIRDS; i++) birdPhase[i] = Math.random() * Math.PI * 2;
    const birdGeo = new BufferGeometry();
    const birdPosAttr = new BufferAttribute(birdPos, 3);
    birdGeo.setAttribute('position', birdPosAttr);
    birdGeo.setAttribute('aPhase', new BufferAttribute(birdPhase, 1));
    const birdMat = new ShaderMaterial({
        glslVersion: GLSL3,
        vertexShader: BIRD_VERT,
        fragmentShader: BIRD_FRAG,
        transparent: true,
        depthTest: true,
        depthWrite: false,
        uniforms: { uTime: time, uDay: dayU },
    });
    const birds = new Points(birdGeo, birdMat);
    birds.frustumCulled = false;
    birds.renderOrder = 5;
    scene.add(birds);
    disposables.push(birdGeo, birdMat);
    /* Two loose flocks wheeling over the city, far enough that a bird is a
       few pixels: one wide slow circle in front of the camera, one further
       and higher off to the side. Positions are cheap enough to do here. */
    const flyBirds = (t: number): void => {
        for (let i = 0; i < BIRDS; i++) {
            const far = i >= 16;
            const k = far ? i - 16 : i;
            const cx = far ? 900 : -250, cz = far ? -1700 : -500, r = far ? 420 : 300;
            const a = t * (far ? 0.05 : 0.07) + k * 0.21 + (far ? 1.7 : 0);
            birdPos[i * 3] = cx + Math.cos(a) * r + Math.sin(t * 0.3 + k) * 22;
            birdPos[i * 3 + 1] = (far ? 900 : 680) + Math.sin(t * 0.5 + k * 1.3) * 26 + k * 5;
            birdPos[i * 3 + 2] = cz + Math.sin(a) * r * 0.55;
        }
        birdPosAttr.needsUpdate = true;
        birdGeo.computeBoundingSphere();
    };
    flyBirds(0);

    /* ---- traffic, on the real roads ---- */
    interface Car {
        way: number;
        t: number;      // metres travelled along the way
        seg: number;    // cached segment index, so the walk is O(1) amortised
        speed: number;
        dir: number;
        streak: number; // metres of trail
    }

    const cars: Car[] = [];
    let carGeo: BufferGeometry | null = null;
    let carHead: Float32Array | null = null;
    let carTail: Float32Array | null = null;
    /** Cumulative arc length per way, so a car can be placed by distance. */
    let wayArc: Float32Array[] = [];

    if (ground && ground.roads.length) {
        wayArc = ground.roads.map(r => {
            const n = r.pts.length / 2;
            const acc = new Float32Array(n);
            for (let i = 1; i < n; i++) {
                const dx = r.pts[i * 2] - r.pts[(i - 1) * 2];
                const dz = r.pts[i * 2 + 1] - r.pts[(i - 1) * 2 + 1];
                acc[i] = acc[i - 1] + Math.hypot(dx, dz);
            }
            return acc;
        });

        // Pick ways in proportion to length times class weight, so an avenue
        // carries a river and a side street carries a trickle — which is
        // also true.
        const total: number[] = [];
        let sum = 0;
        for (let i = 0; i < wayArc.length; i++) {
            sum += wayArc[i][wayArc[i].length - 1] * CAR_WEIGHT[ground.roads[i].cls];
            total.push(sum);
        }

        const rnd = (() => {
            let x = 20260913;
            return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
        })();

        for (let i = 0; i < CAR_COUNT; i++) {
            const pick = rnd() * sum;
            let lo = 0;
            let hi = total.length - 1;
            while (lo < hi) {
                const mid = (lo + hi) >> 1;
                if (total[mid] < pick) lo = mid + 1;
                else hi = mid;
            }
            const len = wayArc[lo][wayArc[lo].length - 1];
            if (len < 40) continue;
            const cls = ground.roads[lo].cls;
            cars.push({
                way: lo,
                t: rnd() * len,
                seg: 0,
                // Arterials run faster than side streets.
                speed: (cls <= 2 ? 16 : cls <= 4 ? 11 : 7) * (0.75 + rnd() * 0.5),
                dir: rnd() < 0.5 ? -1 : 1,
                streak: CAR_STREAK_M[cls] * (0.8 + rnd() * 0.4),
            });
        }

        // Six vertices per car: two triangles spanning tail to head, kerb to
        // kerb. Head and tail positions are rewritten every frame; the
        // corner flags are fixed.
        const n = cars.length;
        carHead = new Float32Array(n * 18);
        carTail = new Float32Array(n * 18);
        const end = new Float32Array(n * 6);
        const side = new Float32Array(n * 6);
        const E = [0, 0, 1, 0, 1, 1];
        const S = [-1, 1, 1, -1, 1, -1];
        for (let i = 0; i < n; i++)
            for (let v = 0; v < 6; v++) {
                end[i * 6 + v] = E[v];
                side[i * 6 + v] = S[v];
            }

        carGeo = new BufferGeometry();
        carGeo.setAttribute('position', new BufferAttribute(carHead, 3));
        carGeo.setAttribute('aTail', new BufferAttribute(carTail, 3));
        carGeo.setAttribute('aEnd', new BufferAttribute(end, 1));
        carGeo.setAttribute('aSide', new BufferAttribute(side, 1));
        carGeo.boundingSphere = null;

        const carMat = new ShaderMaterial({
            glslVersion: GLSL3,
            vertexShader: CAR_VERT,
            fragmentShader: CAR_FRAG,
            // A streak's winding flips with its direction of travel, so half
            // the traffic faces away from the camera. Light has no back.
            side: DoubleSide,
            transparent: true,
            depthTest: true,
            depthWrite: false,
            blending: AdditiveBlending,
            uniforms: {
                uFogDensity: { value: look.fogDensity },
                uPxScale: pxScale,
                uDay: dayU,
            },
        });

        const carMesh = new Mesh(carGeo, carMat);
        carMesh.frustumCulled = false;
        carMesh.renderOrder = 4;
        scene.add(carMesh);
        disposables.push(carGeo, carMat);
    }

    /** Advance every car along its own polyline and write its streak. */
    const driveCars = (dt: number): void => {
        if (!carGeo || !carHead || !carTail || !ground) return;
        for (let i = 0; i < cars.length; i++) {
            const car = cars[i];
            const arc = wayArc[car.way];
            const pts = ground.roads[car.way].pts;
            const len = arc[arc.length - 1];

            car.t += car.speed * dt * car.dir;
            if (car.t < 0) car.t += len;
            else if (car.t >= len) car.t -= len;

            // Walk from the cached segment rather than searching from zero.
            let sIdx = car.seg;
            if (sIdx >= arc.length - 1) sIdx = 0;
            while (sIdx < arc.length - 2 && arc[sIdx + 1] < car.t) sIdx++;
            while (sIdx > 0 && arc[sIdx] > car.t) sIdx--;
            car.seg = sIdx;

            const segLen = Math.max(1e-3, arc[sIdx + 1] - arc[sIdx]);
            const f = Math.min(1, Math.max(0, (car.t - arc[sIdx]) / segLen));
            const x0 = pts[sIdx * 2];
            const z0 = pts[sIdx * 2 + 1];
            const x1 = pts[(sIdx + 1) * 2];
            const z1 = pts[(sIdx + 1) * 2 + 1];

            // Offset to the correct side of the centre line, so the two
            // directions are two streams rather than one. Right-hand traffic.
            const dx = x1 - x0;
            const dz = z1 - z0;
            const inv = 1 / (Math.hypot(dx, dz) || 1);
            const ux = dx * inv;
            const uz = dz * inv;
            const off = 3.4 * car.dir;

            const hx = x0 + dx * f + -dz * inv * off;
            const hz = z0 + dz * f + dx * inv * off;
            // The tail trails the heading. It stays on this segment even
            // across a corner, which at streak length is invisible.
            const tx = hx - ux * car.streak * car.dir;
            const tz = hz - uz * car.streak * car.dir;
            for (let v = 0; v < 6; v++) {
                const o = (i * 6 + v) * 3;
                carHead[o] = hx; carHead[o + 1] = 1.6; carHead[o + 2] = hz;
                carTail[o] = tx; carTail[o + 1] = 1.6; carTail[o + 2] = tz;
            }
        }
        carGeo.getAttribute('position').needsUpdate = true;
        carGeo.getAttribute('aTail').needsUpdate = true;
    };

    const post = createPost(renderer, look, flat);
    post.setDay(dayU.value);
    disposables.push(post);
    const stats = wantStats ? createStats(renderer.getContext() as WebGL2RenderingContext, '__cityStats') : null;

    const tanHalf = Math.tan((FOV_Y * Math.PI) / 360);
    const resize = (): void => {
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (!w || !h) return;
        // The device's own ratio within the pixel budget, like the star
        // field: lit windows and roads are one- and two-pixel features, and
        // a flat 1.5 cap was drawing them at half size on a 3x phone.
        const dpr = pickDpr(w, h, opts.pixelBudget);
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        // Metres per device pixel, per metre of depth: what a road needs to
        // know to hold a minimum width on screen.
        pxScale.value = (2 * tanHalf) / (h * dpr);
        // The drawing buffer's own size: three floors w*dpr, and a target one
        // pixel off from the canvas is a target the composite has to resample.
        post.resize(canvas.width, canvas.height);
        viewport.set(canvas.width, canvas.height);
        // Half resolution: water blurs what it reflects anyway.
        const rw = Math.max(1, canvas.width >> 1);
        const rh = Math.max(1, canvas.height >> 1);
        if (reflRT.width !== rw || reflRT.height !== rh) reflRT.setSize(rw, rh);
    };
    resize();

    /**
     * The sky's orientation is RELATIVE, not absolute.
     *
     * `yaw` and `pitch` come from the star field, whose origin is wherever the
     * catalogue happens to put an interesting piece of sky — at rest it sat at
     * 2.70 rad of yaw and 0.44 of pitch, which pointed this camera 155 degrees
     * away from midtown and tipped it up at the stars. The city was rendering
     * perfectly the whole time, behind the viewer.
     *
     * So the first reading becomes the origin. The city's home view is the
     * sky's home view, and from then on the two turn together.
     */
    let animate = opts.animate;
    const t0 = performance.now();
    let lastFrame = t0;

    let yaw0: number | null = null;
    let pitch0 = 0;
    let yaw = 0;
    let pitch = 0;
    let raf = 0;
    let running = true;
    let paused = false;
    // Under reduced motion the cars still exist; they simply do not move.
    let carsPlaced = false;
    let firstFrame!: () => void;
    const ready = new Promise<void>(resolve => { firstFrame = resolve; });

    // Capped at 60Hz for the same reason the star field is: on a 240Hz
    // display requestAnimationFrame ran this loop 239 times a second. And at
    // 30 on touch-only devices, where nothing turns.
    const minFrameMs = 1000 / (opts.maxFps ?? 60) - 1.5;
    let lastRender = 0;

    const frame = (): void => {
        if (!running || paused) return;
        raf = requestAnimationFrame(frame);
        const t0f = performance.now();
        if (t0f - lastRender < minFrameMs) return;
        lastRender = t0f;
        stats?.begin();
        resize();
        /*
         * MINUS. The sky's yaw grows as the view turns west, so turning with
         * it means turning the camera the other way in three's terms. It was a
         * plus, and the two layers turned against each other: drag right and
         * the stars slid right while the city slid left. Verified by dragging
         * headlessly and comparing frames — see the handoff — not by reading
         * the two conventions and reasoning, which is how it went wrong.
         */
        camera.rotation.y = HOME_YAW - yaw;
        // The sky's pitch is a look-up/look-down and the ground does not follow
        // it one for one — tipping the camera far enough down would put the
        // viewer's own feet in the hero. A third of it keeps the two connected
        // without ever showing what is underneath.
        camera.rotation.x = TILT + pitch * 0.33;

        // Traffic and the beacon blink are the only things that move when
        // nobody is dragging, so they are the only things gated on the motion
        // preference.
        const now = performance.now();
        const dt = Math.min(0.05, (now - lastFrame) / 1000);
        lastFrame = now;
        if (dayU.value !== dayTarget) {
            const step = dt / 0.9;
            dayU.value = dayU.value < dayTarget ? Math.min(dayTarget, dayU.value + step) : Math.max(dayTarget, dayU.value - step);
            post.setDay(dayU.value);
        }
        if (animate || !carsPlaced) {
            driveCars(dt);
            carsPlaced = true;
            time.value = (now - t0) / 1000;
            if (dayU.value > 0.001) flyBirds(time.value);
        }

        if (!flat) renderReflection();

        post.render(scene, camera);
        stats?.end(performance.now() - t0f);
        firstFrame();
    };
    raf = requestAnimationFrame(frame);

    return {
        ready,
        setView(y: number, p: number): void {
            if (yaw0 === null) {
                yaw0 = y;
                pitch0 = p;
            }
            yaw = y - yaw0;
            pitch = p - pitch0;
        },
        resize,
        setDay(day: boolean): void {
            dayTarget = day ? 1 : 0;
        },
        setAnimate(a: boolean): void {
            animate = a;
            blinkU.value = a ? 1 : 0;
        },
        pause(): void {
            if (paused || !running) return;
            paused = true;
            cancelAnimationFrame(raf);
        },
        resume(): void {
            if (!paused || !running) return;
            paused = false;
            // The clock stood still while parked: the traffic must not leap.
            lastFrame = performance.now();
            raf = requestAnimationFrame(frame);
        },
        destroy(): void {
            running = false;
            paused = false;
            cancelAnimationFrame(raf);
            for (const d of disposables) d.dispose();
            renderer.dispose();
        },
    };
}
