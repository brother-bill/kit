/** A point, in the coordinates of the box the bar is placed in. */
export interface LibGameActionBarPoint {
    readonly x: number;
    readonly y: number;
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
    anchor: LibGameActionBarPoint,
    bar: LibGameActionBarSize,
    bounds: LibGameActionBarBounds,
    gap: number = LIB_GAME_ACTION_BAR_GAP,
): LibGameActionBarPosition {
    const right = bounds.left + bounds.width;
    const bottom = bounds.top + bounds.height;

    const above = anchor.y - gap - bar.height;
    const below = anchor.y + gap;
    const fitsAbove = above >= bounds.top;
    const fitsBelow = below + bar.height <= bottom;
    const side: LibGameActionBarPosition['side'] = fitsAbove || !fitsBelow ? 'above' : 'below';

    return {
        left: clamp(anchor.x - bar.width / 2, bounds.left, right - bar.width),
        top: clamp(side === 'above' ? above : below, bounds.top, bottom - bar.height),
        side,
    };
}

/** `value` inside [min, max]; `min` when the range is empty (the bar is bigger than the box). */
function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(value, max));
}
