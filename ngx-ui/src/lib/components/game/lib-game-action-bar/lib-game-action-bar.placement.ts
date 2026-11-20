/** A point, in the coordinates of the box the bar is placed in. */
export interface LibGameActionBarPoint {
    readonly x: number;
    readonly y: number;
}

/**
 * A box to stand the bar beside (a piece's on-screen extent), in the same
 * coordinates as the bounds: the bar centres on it, sits above its top, and
 * flips below its BOTTOM, so a flipped bar never covers the thing it acts on.
 */
export interface LibGameActionBarRect {
    readonly left: number;
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
}

/** What a bar is anchored to: a point, or a box (`LibGameActionBarRect`). */
export type LibGameActionBarAnchor = LibGameActionBarPoint | LibGameActionBarRect;

/** Is this anchor a box rather than a point? */
export function isLibGameActionBarRect(anchor: LibGameActionBarAnchor): anchor is LibGameActionBarRect {
    return 'left' in anchor;
}

/** A size in CSS px. */
export interface LibGameActionBarSize {
    readonly width: number;
    readonly height: number;
}

/** The box the bar must stay inside, in the same coordinates as the anchor. */
export interface LibGameActionBarBounds {
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
}

/** Where the bar goes: its top-left corner, and which side of the anchor it ended up on. */
export interface LibGameActionBarPosition {
    readonly left: number;
    readonly top: number;
    readonly side: 'above' | 'below';
}

/** The default space between the anchor and the bar's edge, in CSS px. */
export const LIB_GAME_ACTION_BAR_GAP = 8;

/**
 * Place a bar of `bar` size next to `anchor` (a piece, a tile, the point a
 * tap landed on), inside `bounds`:
 *
 * - **Centred above** the anchor, `gap` px clear of it, when that fits;
 * - **flipped below** it when there is no room above but there is below;
 *   for a box anchor (`LibGameActionBarRect`) that is below its bottom
 *   edge, and it centres on the box's middle;
 * - **clamped** inside the bounds either way: sideways always, so a piece at
 *   the edge of the board pulls the bar in rather than pushing it off, and
 *   vertically when it fits on neither side (then it overlaps the anchor
 *   rather than leaving the box). A bar wider or taller than the bounds is
 *   pinned to their start (left, top) edge; give it a `max-width` so it
 *   scrolls instead (`lib-game-action-bar` does).
 *
 * Pure: no DOM, so a canvas game can call it with its own numbers.
 */
export function libGameActionBarPlacement(
    anchor: LibGameActionBarAnchor,
    bar: LibGameActionBarSize,
    bounds: LibGameActionBarBounds,
    gap: number = LIB_GAME_ACTION_BAR_GAP,
): LibGameActionBarPosition {
    const right = bounds.left + bounds.width;
    const bottom = bounds.top + bounds.height;

    const box = isLibGameActionBarRect(anchor)
        ? anchor
        : { left: anchor.x, top: anchor.y, right: anchor.x, bottom: anchor.y };
    const centre = (box.left + box.right) / 2;

    const above = box.top - gap - bar.height;
    const below = box.bottom + gap;
    const fitsAbove = above >= bounds.top;
    const fitsBelow = below + bar.height <= bottom;
    const side: LibGameActionBarPosition['side'] = fitsAbove || !fitsBelow ? 'above' : 'below';

    return {
        left: clamp(centre - bar.width / 2, bounds.left, right - bar.width),
        top: clamp(side === 'above' ? above : below, bounds.top, bottom - bar.height),
        side,
    };
}

/** `value` inside [min, max]; `min` when the range is empty (the bar is bigger than the box). */
function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(value, max));
}
