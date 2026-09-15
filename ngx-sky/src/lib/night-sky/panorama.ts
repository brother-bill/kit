/**
 * PAINTED PANORAMA STRIPS — where generated artwork drops into the hero.
 *
 * ------------------------------------------------------------------ the idea
 *
 * The art is a CYLINDER around the viewer, not a picture stuck to the screen.
 *
 * Every earlier attempt mounted painted art as a still plate along the bottom
 * of the hero, and each one fought the best property this page has: you can
 * drag the sky and it turns. A flat plate cannot turn, so the drag lost its
 * answer on the ground and the page read as broken however well the art was
 * graded.
 *
 * A strip sampled by the same `yaw` the stars use turns with the drag. Several
 * strips at different pan rates turn at different speeds, and differential pan
 * IS parallax — real depth rather than a gradient pretending to be depth.
 *
 * --------------------------------------------------------------- the contract
 *
 * This array is EMPTY until art exists, and while it is empty nothing changes:
 * the procedural city keeps the lower frame exactly as it does today. Adding a
 * strip is what switches the shader's own skyline off, because at that point
 * the strips ARE the city and drawing both would pay for the horizon twice.
 *
 * What never switches off is the traffic and the lamps. A road seen from a
 * height is a thin line and a row of moving dots; that is the one thing a
 * shader does better than a painting, because a painted road cannot move. See
 * `guidelines/frontend/hero-plates.md` for the full argument and the prompts.
 */

export interface PanoramaStrip {
    /** Served from `public/`, so `/hero/mid.avif`. */
    src: string;

    /**
     * Fraction of the sky's yaw this strip turns by. The stars are 1.0 by
     * definition, so every strip here is well below it.
     *
     * THESE ARE NOT TUNING KNOBS. They are roughly proportional to 1/distance,
     * and they are the entire illusion: a near layer at 0.38 against a mid at
     * 0.14 is what tells the eye the rooftop is metres away and the city is
     * kilometres. Pick them wrong and you have three pictures sliding over each
     * other rather than one place seen from one spot.
     */
    pan: number;

    /**
     * Where the strip's BOTTOM edge sits, as a fraction of canvas height
     * measured from the bottom. 0 is the bottom edge of the viewport.
     *
     * Negative is legal and usually right for the foreground: a rooftop you are
     * standing on runs off the bottom of the screen rather than floating above
     * it.
     */
    bottom: number;

    /**
     * How many radians of yaw one copy of the strip spans.
     *
     * The drawn height follows from this and the art's own aspect, so a strip
     * is never stretched — widen the arc and it gets smaller, narrow it and it
     * gets bigger, exactly as moving a real backdrop would.
     */
    arc: number;

    /**
     * Optional emissive sibling: ONLY the lit windows, on transparent. Blended
     * additively and breathed at a low frequency.
     *
     * This is how the city comes alive without a video, and because it is cut
     * from the same pixels as `src` it registers perfectly. Paint the lit
     * windows here, never into the strip underneath — a window baked into the
     * plate cannot flicker, and a window that cannot flicker is a yellow
     * rectangle.
     */
    lights?: string;

    /** Overall multiplier, for pinning a strip's exposure without re-exporting. */
    dim?: number;
}

/**
 * Back to front. Order in this array is paint order.
 *
 * The shape that the prompt pack is written for:
 *
 *   { src: '/hero/far.avif',  pan: 0.06, bottom: 0.06, arc: 2.1 }
 *   { src: '/hero/mid.avif',  pan: 0.14, bottom: 0.00, arc: 1.8, lights: '/hero/mid-lights.avif' }
 *   { src: '/hero/near.avif', pan: 0.38, bottom: -0.12, arc: 1.2 }
 */
export const PANORAMA: readonly PanoramaStrip[] = [];
