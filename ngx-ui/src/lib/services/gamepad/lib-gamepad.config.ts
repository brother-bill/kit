import type { Provider } from '@angular/core';
import { InjectionToken } from '@angular/core';

/** Tuning for `LibGamepadService`. Every default is what v1 hard-coded. */
export interface LibGamepadConfig {
    /**
     * Stick and trigger values closer to zero than this read as zero (see
     * `deadzoneShape`).
     * @default 0.15
     */
    deadzone: number;
    /**
     * How a stick's deadzone is measured. `axial` (v1) zeroes each axis on
     * its own and passes the rest through unchanged, so a diagonal snaps to
     * an axis near the centre. `radial` zeroes the stick inside a circle of
     * radius `deadzone` and rescales the rest, so its magnitude ramps from 0
     * at the circle's edge to 1 at full tilt, keeping its direction.
     * Triggers are always cut per value.
     * @default 'axial'
     */
    deadzoneShape: 'axial' | 'radial';
    /**
     * A stick direction bound to an action (`gamepad.stick`) presses once
     * the stick is pushed this far along it, read off the raw axis...
     * @default 0.6
     */
    stickPress: number;
    /**
     * ...and stays pressed until it falls back below this, so a stick
     * resting at the threshold does not chatter. Of the four directions, the
     * dominant axis wins, and a held direction keeps winning until released.
     * @default 0.4
     */
    stickRelease: number;
    /**
     * A held key, button or stick direction re-emits `down` this long after
     * the press... (an action's own `repeat` overrides it)
     * @default 250
     */
    repeatDelayMs: number;
    /**
     * ...and then every this often until it is let go.
     * @default 250
     */
    repeatIntervalMs: number;
    /**
     * How long after an action is armed (`armConfirmGrace`, or registered)
     * a fresh press of it emits nothing, so a mash aimed at what came before
     * does not answer a question nobody has read. A press that lands in the
     * window stays silent, repeats and release included, until it is let
     * go. 0 turns the window off. pmd-online's dialogs use 250.
     * @default 0
     */
    confirmGraceMs: number;
    /**
     * Does (re)registering an action arm it, so an input already held when
     * it arrives emits nothing, release included, until it is let go (a
     * button held through a prompt's arrival does not answer it)?
     * `armConfirmGrace` always does. pmd-online's dialogs use true.
     * @default false
     */
    confirmRequiresFreshPress: boolean;
}

export const DEFAULT_LIB_GAMEPAD_CONFIG: Readonly<LibGamepadConfig> = {
    deadzone: 0.15,
    deadzoneShape: 'axial',
    stickPress: 0.6,
    stickRelease: 0.4,
    repeatDelayMs: 250,
    repeatIntervalMs: 250,
    confirmGraceMs: 0,
    confirmRequiresFreshPress: false,
};

/** The resolved gamepad config. Set it with `provideLibGamepad(...)`. */
export const LIB_GAMEPAD_CONFIG = new InjectionToken<Readonly<LibGamepadConfig>>('LIB_GAMEPAD_CONFIG', {
    providedIn: 'root',
    factory: () => DEFAULT_LIB_GAMEPAD_CONFIG,
});

/**
 * Override any of the gamepad defaults; the rest keep theirs.
 *
 * @example
 * ```ts
 * providers: [provideLibGamepad({ confirmGraceMs: 250, confirmRequiresFreshPress: true })]
 * ```
 */
export function provideLibGamepad(config: Partial<LibGamepadConfig> = {}): Provider {
    return { provide: LIB_GAMEPAD_CONFIG, useValue: { ...DEFAULT_LIB_GAMEPAD_CONFIG, ...config } };
}
