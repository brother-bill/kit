/**
 * FRAME STATS, for measuring rather than guessing.
 *
 * GPU time per frame from `EXT_disjoint_timer_query_webgl2` (one query per
 * frame, read back a few frames later so nothing stalls), plus the CPU time
 * the frame function itself took. Exposed on `window.__cityStats` so a
 * DevTools session on a real GPU can read them. Only when asked for.
 */
export interface FrameStats {
    begin(): void;
    end(cpuMs: number): void;
}

export function createStats(gl: WebGL2RenderingContext, name: string): FrameStats | null {
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as {
        TIME_ELAPSED_EXT: number;
        GPU_DISJOINT_EXT: number;
    } | null;
    if (!ext) return null;
    const pending: WebGLQuery[] = [];
    let gpuMs = 0;
    let cpuMs = 0;
    let frames = 0;
    let last = performance.now();
    let fps = 0;
    const out = { gpuMs: 0, cpuMs: 0, fps: 0, gpu: '' };
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    out.gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : 'hidden';
    (window as unknown as Record<string, unknown>)[name] = out;
    let current: WebGLQuery | null = null;
    return {
        begin() {
            current = gl.createQuery();
            // The DOM typings declare `createQuery(): WebGLQuery`, so the rule
            // reads this guard as dead. It is not: every WebGL `create*` call
            // returns null once the context is lost, and this renderer loses
            // its context on purpose (see `destroy` in night-sky.component.ts).
            // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
            if (current) gl.beginQuery(ext.TIME_ELAPSED_EXT, current);
        },
        end(cpu) {
            if (current) {
                gl.endQuery(ext.TIME_ELAPSED_EXT);
                pending.push(current);
                current = null;
            }
            cpuMs = cpuMs * 0.95 + cpu * 0.05;
            frames++;
            const now = performance.now();
            if (now - last > 1000) {
                fps = (frames * 1000) / (now - last);
                frames = 0;
                last = now;
            }
            // Read back whatever has finished, oldest first.
            while (pending.length) {
                const q = pending[0];
                const ready = gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE) as boolean;
                if (!ready) break;
                pending.shift();
                const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT) as boolean;
                if (!disjoint) {
                    const ns = gl.getQueryParameter(q, gl.QUERY_RESULT) as number;
                    gpuMs = gpuMs * 0.9 + (ns / 1e6) * 0.1;
                }
                gl.deleteQuery(q);
            }
            out.gpuMs = +gpuMs.toFixed(2);
            out.cpuMs = +cpuMs.toFixed(2);
            out.fps = +fps.toFixed(1);
        },
    };
}
