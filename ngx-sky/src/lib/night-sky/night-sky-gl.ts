/**
 * The sky, rendered as a field instead of as objects.
 *
 * WHY THIS EXISTS. The SVG version it sits on top of is ~640 circles over
 * layered radial gradients, and the honest verdict on it was "gimmicky". That
 * is a property of the renderer, not of its parameters:
 *
 *   · Layered `radial-gradient` is the standard space-background hack. It
 *     reads as a gradient mesh because it has no structure — real gas is
 *     fractal at every scale.
 *   · Circles look like circles. A star is a light source with a point-spread
 *     function and bloom, not a filled disc.
 *   · Nothing occludes anything. In a real sky, dust lanes pass IN FRONT of
 *     stars and swallow them, and that single cue carries more depth than any
 *     amount of parallax. It is impossible with discs over a gradient.
 *
 * So this is a full-screen quad and a fragment shader: a continuous luminance
 * field from domain-warped fBm, stars with real falloff, and dust that
 * actually extincts what is behind it.
 *
 * COST. Raw WebGL2 — no library. This replaced a three.js coin pile that cost
 * a 527 kB lazy chunk; the whole renderer is a few kB of our own source and
 * loads behind a dynamic import, so the initial bundle never sees it.
 *
 * The SVG sky stays mounted underneath as the base layer. If WebGL is
 * unavailable, the context is lost, or motion is off, that is what a visitor
 * gets — a complete sky either way, never an empty box.
 */

const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `#version 300 es
precision highp float;

uniform vec2  uRes;
uniform float uTime;
uniform vec3  uCool;    // gas, cool pole
uniform vec3  uWarm;    // gas, warm pole
uniform vec3  uTint;    // gas, third accent
uniform vec3  uGround;  // the committed ground the sky sits on
uniform float uGas;     // how much gas structure shows
uniform float uStar;    // star gain
out vec4 outColor;

// ---------------------------------------------------------------- hashing

float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}

vec2 hash22(vec2 p) {
    vec3 a = fract(vec3(p.xyx) * vec3(123.34, 234.34, 345.65));
    a += dot(a, a + 34.45);
    return fract(vec2(a.x * a.y, a.y * a.z));
}

// ------------------------------------------------------------------ noise

float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 6; i++) {
        v += a * vnoise(p);
        p *= 2.03;
        a *= 0.5;
    }
    return v;
}

/**
 * Domain warping: fbm whose INPUT is itself fbm. This is what produces the
 * filament-and-void structure gas actually has; a plain fbm looks like cloud,
 * and a radial gradient looks like a gradient.
 */
float warped(vec2 p, out float detail) {
    vec2 q = vec2(fbm(p), fbm(p + vec2(5.2, 1.3)));
    vec2 r = vec2(fbm(p + 4.0 * q + vec2(1.7, 9.2)), fbm(p + 4.0 * q + vec2(8.3, 2.8)));
    detail = length(r);
    return fbm(p + 4.0 * r);
}

// ------------------------------------------------------------------ stars

/**
 * One depth of stars. Cells are seeded by grid id; sparsity keeps most cells
 * empty so the field never looks like a lattice. Brightness falls off as
 * 1/d^2, which is the point-spread that makes a star read as light rather
 * than as a dot — and it is why a bright star gets a halo for free.
 */
vec3 starLayer(vec2 uv, float density, float sparsity, float gain) {
    vec2 g = uv * density;
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;

    vec3 acc = vec3(0.0);
    // Sample the 3x3 neighbourhood so a star's glow crosses cell borders.
    for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
            vec2 cell = vec2(float(x), float(y));
            vec2 cid = id + cell;
            float h = hash21(cid);
            if (h < sparsity) continue;

            vec2 off = (hash22(cid) - 0.5) * 0.8;
            float d = length(f - cell - off);

            float mag = hash21(cid + 7.77);
            float bright = pow(mag, 2.6);
            float core = bright / (d * d * 1050.0 + 0.5);

            // Spectral tint: cool blue-white through warm amber, weighted warm.
            float t = hash21(cid + 3.31);
            vec3 tint = mix(vec3(0.72, 0.82, 1.0), vec3(1.0, 0.86, 0.66), smoothstep(0.25, 0.95, t));
            tint = mix(tint, vec3(1.0, 0.78, 0.82), step(0.965, t) * 0.7);

            // A slow, per-star scintillation. Never a blink.
            float tw = 0.82 + 0.18 * sin(uTime * (0.25 + mag * 0.5) + h * 43.0);

            acc += tint * core * gain * tw;
        }
    }
    return acc;
}

void main() {
    vec2 frag = gl_FragCoord.xy;
    vec2 uv = (frag - 0.5 * uRes) / uRes.y;

    // Slow drift through the field. The camera never arrives anywhere.
    float t = uTime * 0.006;

    // ---- gas -------------------------------------------------------------
    float detail;
    float n = warped(uv * 1.35 + vec2(t * 0.6, t * 0.35), detail);
    float gas = smoothstep(0.32, 0.92, n);

    // Two emission colours, mixed by a second, slower field so the cloud is
    // never one hue. Cool violet through the middle, warm amber at the edges.
    float hueMix = fbm(uv * 0.9 - vec2(t * 0.3, 0.0));
    vec3 gasCol = mix(uCool, uWarm, smoothstep(0.35, 0.75, hueMix));
    gasCol = mix(gasCol, uTint, smoothstep(0.62, 0.95, detail) * 0.45);

    vec3 col = gasCol * gas * uGas;

    // ---- dust ------------------------------------------------------------
    // The extinction layer. This is the depth cue the SVG sky could not have:
    // it multiplies the starlight BEHIND it, so lanes of dust genuinely
    // swallow the field rather than sitting over it as a tint.
    float dust = fbm(uv * 2.1 + vec2(t * 0.9, -t * 0.4));
    float extinction = 1.0 - smoothstep(0.44, 0.82, dust) * 0.62;

    // ---- stars -----------------------------------------------------------
    // Three depths, each drifting at its own rate. The parallax between them
    // is what reads as distance.
    vec3 stars = vec3(0.0);
    stars += starLayer(uv + vec2(t * 0.26, t * 0.14),  9.0, 0.880, 1.00 * uStar);
    stars += starLayer(uv + vec2(t * 0.48, t * 0.26), 18.0, 0.890, 0.72 * uStar);
    stars += starLayer(uv + vec2(t * 0.80, t * 0.44), 34.0, 0.905, 0.48 * uStar);
    stars += starLayer(uv + vec2(t * 1.20, t * 0.66), 62.0, 0.915, 0.30 * uStar);

    col += stars * extinction;

    // ---- finish ----------------------------------------------------------
    // Vignette: keeps the reading column on the darkest part of the frame.
    float vig = 1.0 - smoothstep(0.42, 1.25, length(uv * vec2(0.82, 1.0)));
    col *= mix(0.45, 1.0, vig);

    // The committed ground, so the sky sits on the brand rather than on black.
    col += uGround;

    // Filmic-ish shoulder, then grain — the last thing that separates a render
    // from a raw buffer.
    col = col / (col + 0.72);
    float grain = hash21(frag + fract(uTime) * 100.0);
    col += (grain - 0.5) * 0.022;

    outColor = vec4(max(col, 0.0), 1.0);
}
`;

/**
 * THE LONG EVENING — the light-mode sky.
 *
 * Same idea as the night program and the same reason for existing: a city at
 * golden hour drawn as a FIELD, not as objects. Buildings are a flat-topped
 * step function of x evaluated per pixel, three depths of it, each mixed
 * toward the sky by an aerial-perspective term. That haze mix is this
 * program's equivalent of the night program's dust extinction — the one cue
 * that makes distance read, and the one a stack of PNGs cannot fake because
 * the amount of air in front of a building has to vary with its depth.
 *
 * The upper 60% of the frame is deliberately PALE. Hero copy sits on it in
 * Ink #171717, and a sunset that ran saturated all the way up would be a
 * beautiful sky nobody could read a headline against.
 */
const CITY_FRAG = `#version 300 es
precision highp float;

uniform vec2  uRes;
uniform float uTime;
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

float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
        v += a * vnoise(p);
        p *= 2.07;
        a *= 0.5;
    }
    return v;
}

// Where the city meets the sky, in uv units below centre. uv is normalised by
// HEIGHT, so -0.34 is 84% down the viewport at every aspect ratio — and that
// stability is the whole reason the hero copy can be placed against this.
//
// The first cut put it at -0.135 and the skyline ate the middle of the frame:
// the lede rendered over rooftops and the CTA sat on a wall of windows. A
// backdrop that competes with the text it is behind is not a backdrop.
const float HORIZON = -0.34;

/**
 * The roofline of one depth layer: a flat top per column, so the silhouette
 * is architecture rather than noise. One column in twenty gets a spire, which
 * is what stops a skyline reading as a bar chart.
 */
float cityTop(float x, float seed, float cellW, float baseH, float spire) {
    float c = floor(x / cellW) + seed;
    float r = hash11(c);
    float h = baseH * (0.28 + 0.72 * r);
    h *= mix(1.0, spire, step(0.955, hash11(c + 31.7)));
    return HORIZON + h;
}

void main() {
    vec2 frag = gl_FragCoord.xy;
    vec2 uv = (frag - 0.5 * uRes) / uRes.y;
    // Half a pixel in uv units — the antialiasing width for every roofline.
    float px = 1.2 / uRes.y;
    float t = uTime;

    // ---- sky -------------------------------------------------------------
    // Gold at the horizon, peach through the middle, pale blue overhead. The
    // last stop is the one that keeps the headline readable.
    float h = clamp((uv.y - HORIZON) / 0.72, 0.0, 1.0);
    vec3 sky = mix(vec3(1.000, 0.816, 0.560), vec3(0.996, 0.902, 0.812), smoothstep(0.0, 0.30, h));
    sky = mix(sky, vec3(0.878, 0.894, 0.949), smoothstep(0.26, 0.78, h));
    sky = mix(sky, vec3(0.796, 0.831, 0.925), smoothstep(0.70, 1.00, h));

    vec3 col = sky;

    // ---- sun -------------------------------------------------------------
    // Off to the right, so the reading column on the left stays the calm part
    // of the frame. Bloom first, then the disc punched over it.
    // Suppressed entirely when a painted skyline is mounted: the painting has
    // a sun in it, and two suns in one sky is not a subtle mistake.
    vec2 sunP = vec2(0.50, HORIZON + 0.145);
    float sd = length(uv - sunP);
    col += vec3(1.00, 0.74, 0.42) * exp(-sd * 5.2) * 0.55 * (1.0 - uPlate);
    col = mix(col, vec3(1.000, 0.965, 0.900), smoothstep(0.052, 0.040, sd) * (1.0 - uPlate));

    // ---- cloud bands -----------------------------------------------------
    // fbm stretched 4.6x vertically, which is what turns cloud into STRATUS —
    // long horizontal shelves rather than the popcorn a square fbm gives.
    float cd = fbm(vec2(uv.x * 1.15 + t * 0.006, (uv.y - 0.08) * 4.6));
    float band = smoothstep(0.44, 0.78, cd)
               * smoothstep(-0.02, 0.16, uv.y)
               * smoothstep(0.62, 0.30, uv.y);
    float lit = exp(-length(uv - sunP) * 2.1);
    vec3 cloud = mix(vec3(0.98, 0.90, 0.88), vec3(1.00, 0.80, 0.58), lit);
    cloud = mix(cloud, vec3(0.72, 0.68, 0.76), 0.35 * smoothstep(0.20, 0.55, uv.y));
    col = mix(col, cloud, band * 0.62);

    // ---- horizon glow ----------------------------------------------------
    col += vec3(1.00, 0.72, 0.42) * exp(-abs(uv.y - HORIZON) * 26.0) * 0.30;

    // Twilight indigo. Never black — a black silhouette at golden hour is a
    // cutout, and the whole point here is air.
    vec3 ink = vec3(0.157, 0.129, 0.196);

    // The drawn skyline, which a painted plate replaces outright.
    if (uPlate < 0.5) {
        // ---- skyline, far to near --------------------------------------------
        // The three drift rates are the parallax. They are tiny on purpose: this
        // is a slow camera pan over a still city, not a moving city.
        // Every layer is toned PER BUILDING. This is the difference between a
        // skyline and a wall: below the horizon all three masks are 1, so without
        // a per-building term the bottom sixth of the frame is a single flat fill
        // and the towers stop existing at exactly the point they get closest.
        float ax = uv.x + t * 0.0012;
        float topA = cityTop(ax, 3.0, 0.115, 0.068, 1.45);
        float toneA = 0.90 + 0.20 * hash11(floor(ax / 0.115) + 3.0);
        col = mix(col, mix(ink, col, 0.70) * toneA, smoothstep(topA + px, topA - px, uv.y));

        float ex = uv.x + t * 0.0022;
        float topB = cityTop(ex, 17.0, 0.078, 0.095, 1.40);
        float toneB = 0.88 + 0.24 * hash11(floor(ex / 0.078) + 17.0);
        col = mix(col, mix(ink, col, 0.44) * toneB, smoothstep(topB + px, topB - px, uv.y));

        float nx = uv.x + t * 0.0036;
        float topC = cityTop(nx, 41.0, 0.052, 0.135, 1.0);
        float mC = smoothstep(topC + px, topC - px, uv.y);

        // The near layer darkens toward the bottom of the frame. Without this the
        // foreground is one flat fill from the roofline to the edge of the screen,
        // which is what a silhouette looks like and not what a city looks like.
        vec3 nearCol = mix(ink, col, 0.16) * (1.0 - smoothstep(HORIZON, -0.52, uv.y) * 0.30);

        // ---- windows ---------------------------------------------------------
        // Keyed to the BUILDING, not to the screen: bi is the building index and
        // rows are measured DOWN FROM THAT BUILDING'S OWN ROOFLINE, so every column
        // of windows starts a fixed distance below its roof and stays inside its
        // walls. A global lattice — which is what the first cut used — ignores
        // where the buildings are, and the result reads as confetti thrown at a
        // wall rather than as lit floors.
        float bx = nx / 0.052;
        float bi = floor(bx);
        float bf = fract(bx);

        // Same per-building tone as the layers behind, plus a hairline down each
        // party wall — the two cues that let one tower be told from the next once
        // their rooflines are off screen.
        nearCol *= 0.88 + 0.24 * hash11(bi + 5.5);
        nearCol *= 1.0 - 0.14 * (smoothstep(0.03, 0.0, bf) + smoothstep(0.97, 1.0, bf));

        // Some buildings are simply dark. A city where every tower is lit is a
        // render; a city with gaps is a city.
        float lived = step(0.34, hash11(bi + 71.3));

        float below = topC - uv.y;              // depth beneath this roof
        vec2 wq = vec2(bf * 4.0, below * 58.0);
        vec2 wc = floor(wq);
        vec2 wf = fract(wq);

        float on = step(0.68, hash21(vec2(bi * 4.0 + wc.x, wc.y))) * lived;
        float shape = step(0.16, wf.x) * step(wf.x, 0.60) * step(0.20, wf.y) * step(wf.y, 0.64);
        float breathe = 0.55 + 0.45 * sin(t * 0.5 + hash21(wc + bi + 9.1) * 43.0);
        // Skip the top row so nothing sits on the roof edge, then fade with depth:
        // upper floors lit, lower floors falling into the evening. Without the
        // fade the whole foreground is an evenly-lit field to the bottom of the
        // screen, which is the one thing a real skyline never looks like.
        float depth = step(0.014, below) * (1.0 - smoothstep(0.09, 0.32, below));

        nearCol += vec3(1.00, 0.74, 0.36) * on * shape * breathe * depth * 0.62;

        col = mix(col, nearCol, mC);

        // ---- rim light -------------------------------------------------------
        // The sun is behind the city, so every roofline catches a thread of it.
        // One line of pixels, and it is most of what separates "buildings" from
        // "a shape cut out of the sky".
        col += vec3(1.00, 0.82, 0.55) * exp(-max(below, 0.0) * 620.0) * mC * 0.55;
        col += vec3(1.00, 0.82, 0.55) * exp(-max(topB - uv.y, 0.0) * 620.0)
             * smoothstep(topB + px, topB - px, uv.y) * (1.0 - mC) * 0.30;
    }

    // ---- finish ----------------------------------------------------------
    // A far gentler vignette than the night program: this frame wants air, and
    // the night one wants the reading column sitting in the dark.
    float vig = 1.0 - smoothstep(0.55, 1.35, length(uv * vec2(0.80, 1.0)));
    col *= mix(0.90, 1.0, vig);

    float grain = hash21(frag + fract(uTime) * 100.0);
    col += (grain - 0.5) * 0.016;

    outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

export interface SkyHandle {
    destroy(): void;
}

/**
 * Atmospheres.
 *
 * The three night moods are one program: they differ in what the gas is made
 * of and how loudly it speaks, not in how it is drawn. `dusk` is the other
 * program entirely — light mode is not the night sky with the brightness
 * turned up, it is a different place at a different hour, and pretending
 * otherwise is how you get a grey page.
 */
export type SkyMood = 'aurora' | 'void' | 'ember' | 'dusk';

/** Moods drawn by the city program rather than the star program. */
const CITY_MOODS: ReadonlySet<string> = new Set(['dusk']);

interface MoodSpec {
    cool: [number, number, number];
    warm: [number, number, number];
    tint: [number, number, number];
    ground: [number, number, number];
    gas: number;
    star: number;
}

const MOODS: Record<SkyMood, MoodSpec> = {
    // Violet through amber with a mint filament — the sky as it stands today.
    aurora: {
        cool: [0.30, 0.24, 0.62],
        warm: [0.66, 0.28, 0.20],
        tint: [0.16, 0.52, 0.42],
        ground: [0.027, 0.016, 0.039],
        gas: 0.30,
        star: 1.0,
    },
    // Dala's lesson: the void IS the design. Almost no gas, pure black ground,
    // and the stars carry the whole frame.
    void: {
        cool: [0.16, 0.14, 0.34],
        warm: [0.26, 0.16, 0.30],
        tint: [0.10, 0.30, 0.34],
        ground: [0.0, 0.0, 0.0],
        gas: 0.11,
        star: 1.35,
    },
    // Slash's lesson: monochrome restraint with one warm accent. A near-black
    // canvas warmed by copper rather than coloured by it.
    ember: {
        cool: [0.20, 0.17, 0.22],
        warm: [0.52, 0.34, 0.18],
        tint: [0.42, 0.30, 0.16],
        ground: [0.031, 0.031, 0.037],
        gas: 0.20,
        star: 0.9,
    },
    // The city program takes no mood uniforms — its palette is the hour of the
    // day, which is not a parameter. The row exists so the record stays total.
    dusk: {
        cool: [0, 0, 0],
        warm: [0, 0, 0],
        tint: [0, 0, 0],
        ground: [0, 0, 0],
        gas: 0,
        star: 0,
    },
};

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
    }
    return sh;
}

/**
 * Start rendering into `canvas`. Returns null when WebGL2 is unavailable or
 * the program fails to build — the caller keeps the SVG sky in that case.
 */
export function startSky(
    canvas: HTMLCanvasElement,
    mood: SkyMood = 'aurora',
    plate = false,
): SkyHandle | null {
    const gl = canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        // The sky is decorative and static-ish; let the browser drop us onto
        // the integrated GPU rather than spinning up the discrete one.
        powerPreference: 'low-power',
        preserveDrawingBuffer: false,
    });
    if (!gl) return null;

    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(
        gl,
        gl.FRAGMENT_SHADER,
        CITY_MOODS.has(mood) ? CITY_FRAG : FRAG,
    );
    if (!vs || !fs) return null;

    const prog = gl.createProgram();
    if (!prog) return null;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]),
        gl.STATIC_DRAW,
    );
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, 'uRes');
    const uTime = gl.getUniformLocation(prog, 'uTime');

    // The city program declares none of these. `getUniformLocation` returns null
    // for a name the program does not have, and `gl.uniform*` with a null
    // location is a defined no-op — so this needs no branch.
    const m = MOODS[mood] ?? MOODS.aurora;
    gl.uniform3f(gl.getUniformLocation(prog, 'uCool'), ...m.cool);
    gl.uniform3f(gl.getUniformLocation(prog, 'uWarm'), ...m.warm);
    gl.uniform3f(gl.getUniformLocation(prog, 'uTint'), ...m.tint);
    gl.uniform3f(gl.getUniformLocation(prog, 'uGround'), ...m.ground);
    gl.uniform1f(gl.getUniformLocation(prog, 'uGas'), m.gas);
    gl.uniform1f(gl.getUniformLocation(prog, 'uStar'), m.star);
    gl.uniform1f(gl.getUniformLocation(prog, 'uPlate'), plate ? 1 : 0);

    // Half-resolution on high-DPR screens. The field is all low-frequency
    // detail plus points; at 2x it costs four times the fill for detail nobody
    // can see, and this runs behind text for the whole visit.
    const scale = Math.min(window.devicePixelRatio || 1, 1.5);

    let raf = 0;
    let running = true;
    const start = performance.now();

    const resize = (): void => {
        const w = Math.max(1, Math.round(canvas.clientWidth * scale));
        const h = Math.max(1, Math.round(canvas.clientHeight * scale));
        if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
            gl.viewport(0, 0, w, h);
        }
        gl.uniform2f(uRes, canvas.width, canvas.height);
    };

    const frame = (): void => {
        if (!running) return;
        resize();
        gl.uniform1f(uTime, (performance.now() - start) / 1000);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        raf = requestAnimationFrame(frame);
    };

    // A background animation has no business burning frames on a hidden tab.
    const onVisibility = (): void => {
        if (document.hidden) {
            running = false;
            cancelAnimationFrame(raf);
        } else if (!running) {
            running = true;
            raf = requestAnimationFrame(frame);
        }
    };
    document.addEventListener('visibilitychange', onVisibility);

    // Context loss is normal (GPU reset, tab backgrounded for long enough).
    // Stop cleanly and let the SVG base layer carry the page.
    const onLost = (e: Event): void => {
        e.preventDefault();
        running = false;
        cancelAnimationFrame(raf);
        canvas.dataset['skyLost'] = 'true';
    };
    canvas.addEventListener('webglcontextlost', onLost);

    raf = requestAnimationFrame(frame);

    return {
        destroy(): void {
            running = false;
            cancelAnimationFrame(raf);
            document.removeEventListener('visibilitychange', onVisibility);
            canvas.removeEventListener('webglcontextlost', onLost);
            gl.getExtension('WEBGL_lose_context')?.loseContext();
        },
    };
}
