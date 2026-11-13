import { afterEach, describe, expect, it, vi } from 'vitest';
import { startCity } from './city-3d';
import { startStarField } from './star-field';

/**
 * NO GPU, NO SHADER SKY. Both canvases ask for a WebGL context that fails on
 * a major performance caveat (a software renderer such as SwiftShader), so a
 * machine without a usable GPU gets the SVG sky instead of a page whose main
 * thread the CPU-rendered canvases hold for seconds at a time. The
 * component's own spec covers what it shows once the renderer resolves null.
 */
describe('the sky’s WebGL contexts', () => {
    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    /** Refuse every context, and record what each request asked for. */
    const refuseContexts = () =>
        vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    it('the star field asks for a context that refuses a software renderer, and resolves null without one', async () => {
        const getContext = refuseContexts();

        const handle = await startStarField(document.createElement('canvas'), {
            interactive: false,
            animate: false,
        });

        expect(handle).toBeNull();
        expect(getContext).toHaveBeenCalledWith(
            'webgl2',
            expect.objectContaining({ failIfMajorPerformanceCaveat: true }),
        );
    });

    it('the city asks for one too, and resolves null when it is refused', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => new Response(new ArrayBuffer(16), { status: 200 })),
        );
        const getContext = refuseContexts();

        const handle = await startCity(document.createElement('canvas'), {
            animate: false,
            base: '/sky-refused-context',
        });

        expect(handle).toBeNull();
        expect(getContext).toHaveBeenCalledWith(
            expect.stringMatching(/^webgl/),
            expect.objectContaining({ failIfMajorPerformanceCaveat: true }),
        );
    });
});
