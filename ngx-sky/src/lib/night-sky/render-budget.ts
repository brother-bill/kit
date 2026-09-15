/**
 * How many device pixels a backdrop is allowed to draw, and the pixel ratio
 * that gets it there.
 *
 * Both canvases used to cap the pixel ratio at 1.5, on the argument that a
 * backdrop behind text resolves no detail at 2x or 3x. That is true of the
 * gas and the ground and false of everything with an edge — a star is a
 * two-pixel point, a lit window is a two-pixel square, a road is a one-pixel
 * line — and on a 3x phone the cap meant drawing at half the screen's
 * resolution and letting the compositor upscale it, which is exactly the
 * blur the owner saw on an iPhone.
 *
 * The cap was never really about the ratio; it was about the FILL. So this
 * budgets the fill directly: the ratio is the device's own, brought down only
 * as far as it takes to keep width x height x ratio^2 under a fixed number of
 * pixels. A phone (390 x 844 css) draws at its native 3x and stays under it; a
 * desktop at 1800 x 1100 lands on the same 1.5x it always had; a tablet at 2x
 * comes out around 1.8x. Same work per frame everywhere, and the small
 * screens finally get the pixels they have.
 */
export const PIXEL_BUDGET = 4.5e6;

export function pickDpr(cssW: number, cssH: number, budget: number = PIXEL_BUDGET): number {
    const native = window.devicePixelRatio || 1;
    const area = Math.max(1, cssW * cssH);
    const fit = Math.sqrt(budget / area);
    // Two decimals: a ratio that changes on every resize event by a hair
    // reallocates every render target for nothing.
    return Math.max(1, Math.floor(Math.min(native, fit) * 100) / 100);
}

/**
 * Whether this is a device with no way to drag the sky: touch only, no hover.
 * On those the view never turns, so the only motion is ambient — twinkle,
 * traffic, water — and half the frame rate is invisible while the pixels
 * saved by it are not.
 */
export function isTouchOnly(): boolean {
    return typeof matchMedia === 'function' && matchMedia('(hover: none) and (pointer: coarse)').matches;
}
