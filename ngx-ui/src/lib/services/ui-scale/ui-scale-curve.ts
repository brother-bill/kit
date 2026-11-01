/**
 * The pure arithmetic behind {@link LibUiScaleService}: no DOM, no Angular,
 * so the curve and the clamp can be unit-tested as plain functions and read
 * as a specification.
 *
 * All widths are **CSS pixels**, which already include OS display scaling: a
 * 4K monitor at Windows 200% reports 1920 CSS px and gets the same fluid
 * default as a 1080p monitor, which is right, because the OS has already
 * doubled everything once. Only a 4K monitor at 100% (3840 CSS px) reaches
 * the top of the curve. For the same reason `devicePixelRatio` is tracked by
 * the service but never multiplied in.
 */

/** The smallest UI scale a user may choose: 87.5%, material's body-medium. */
export const UI_SCALE_PREFERENCE_MIN = 0.875;
/** The largest UI scale a user may choose. */
export const UI_SCALE_PREFERENCE_MAX = 1.5;
/** The preference when nothing is stored, or what is stored is garbage. */
export const UI_SCALE_PREFERENCE_DEFAULT = 1;

/** Below this width the fluid default is flat at 1: laptops are untouched. */
const FLAT_UNTIL_PX = 1280;
/** The plateau tt-budget's clamp reaches, held from ~2432px to 2560px. */
const PLATEAU_SCALE = 1.18;
const PLATEAU_UNTIL_PX = 2560;
/** The top of the curve, reached at a 4K monitor at 100% OS scaling. */
const MAX_SCALE = 1.25;
const MAX_FROM_PX = 3840;

/**
 * The viewport-driven default scale, before the user's preference.
 *
 * This is tt-budget's `font-size: clamp(100%, 80% + 0.25vw, 118%)` lifted
 * into TypeScript and extended past where `vw` stopped:
 *
 * | CSS width  | scale                                            |
 * |------------|--------------------------------------------------|
 * | ≤ 1280     | 1.0 (flat)                                       |
 * | 1280–2432  | 0.8 + w / 6400 (0.25vw), 1.1 at 1920             |
 * | 2432–2560  | 1.18 (the old ceiling, held)                      |
 * | 2560–3840  | linear from 1.18 to 1.25                          |
 * | ≥ 3840     | 1.25                                             |
 *
 * Browser zoom shrinks the CSS width, so zooming *in* lowers this default
 * exactly as it lowered the `vw` clamp. That is left alone on purpose: zoom
 * is the user's own multiplier on top, and fighting it would make 200% zoom
 * (WCAG 2.2 SC 1.4.4) land somewhere other than 200%.
 */
export function fluidUiScale(cssWidthPx: number): number {
    if (!Number.isFinite(cssWidthPx) || cssWidthPx <= FLAT_UNTIL_PX) return 1;
    if (cssWidthPx <= PLATEAU_UNTIL_PX) {
        return Math.min(PLATEAU_SCALE, 0.8 + cssWidthPx / 6400);
    }
    if (cssWidthPx >= MAX_FROM_PX) return MAX_SCALE;
    const progress = (cssWidthPx - PLATEAU_UNTIL_PX) / (MAX_FROM_PX - PLATEAU_UNTIL_PX);
    return PLATEAU_SCALE + (MAX_SCALE - PLATEAU_SCALE) * progress;
}

/**
 * Clamp a user preference to [{@link UI_SCALE_PREFERENCE_MIN},
 * {@link UI_SCALE_PREFERENCE_MAX}]. Anything that is not a finite number
 * (`NaN`, `Infinity`, a string that did not parse, `undefined`) is the
 * default, 1, never a clamped edge: corrupt storage must not shrink or
 * enlarge the UI.
 */
export function clampUiScalePreference(value: unknown): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
        return UI_SCALE_PREFERENCE_DEFAULT;
    }
    return Math.min(UI_SCALE_PREFERENCE_MAX, Math.max(UI_SCALE_PREFERENCE_MIN, value));
}
