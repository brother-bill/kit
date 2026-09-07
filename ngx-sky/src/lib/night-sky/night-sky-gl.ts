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
    vec3 cool = vec3(0.30, 0.24, 0.62);
    vec3 warm = vec3(0.66, 0.28, 0.20);
    vec3 mint = vec3(0.16, 0.52, 0.42);
    vec3 gasCol = mix(cool, warm, smoothstep(0.35, 0.75, hueMix));
    gasCol = mix(gasCol, mint, smoothstep(0.62, 0.95, detail) * 0.45);

    vec3 col = gasCol * gas * 0.30;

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
    stars += starLayer(uv + vec2(t * 0.26, t * 0.14),  9.0, 0.880, 1.00);
    stars += starLayer(uv + vec2(t * 0.48, t * 0.26), 18.0, 0.890, 0.72);
    stars += starLayer(uv + vec2(t * 0.80, t * 0.44), 34.0, 0.905, 0.48);
    stars += starLayer(uv + vec2(t * 1.20, t * 0.66), 62.0, 0.915, 0.30);

    col += stars * extinction;

    // ---- finish ----------------------------------------------------------
    // Vignette: keeps the reading column on the darkest part of the frame.
    float vig = 1.0 - smoothstep(0.42, 1.25, length(uv * vec2(0.82, 1.0)));
    col *= mix(0.45, 1.0, vig);

    // The committed ground, so the sky sits on the brand rather than on black.
    col += vec3(0.027, 0.016, 0.039);

    // Filmic-ish shoulder, then grain — the last thing that separates a render
    // from a raw buffer.
    col = col / (col + 0.72);
    float grain = hash21(frag + fract(uTime) * 100.0);
    col += (grain - 0.5) * 0.022;

    outColor = vec4(max(col, 0.0), 1.0);
}
`;

export interface SkyHandle {
    destroy(): void;
}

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
export function startSky(canvas: HTMLCanvasElement): SkyHandle | null {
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
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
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
