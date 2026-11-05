import type { Provider } from '@angular/core';
import { InjectionToken } from '@angular/core';

/** Tuning for `LibGamepadService`. Every default is what v1 hard-coded. */
export interface LibGamepadConfig {
    /**
     * Stick and trigger values closer to zero than this read as zero, per
     * axis.
     * @default 0.15
     */
    deadzone: number;
    /**
     * A held key or button re-emits `down` this long after the press...
     * @default 250
     */
    repeatDelayMs: number;
    /**
     * ...and then every this often until it is let go.
     * @default 250
     */
    repeatIntervalMs: number;
    /**
     * How long after a confirm prompt opens nothing may answer it, so a mash
     * aimed at what came before does not answer a question nobody has read.
     * 0 turns the window off. pmd-online's dialogs use 250.
     * @default 0
     */
    confirmGraceMs: number;
    /**
     * Must the confirm input be seen up after the prompt opened before a
     * press counts (a button held through the prompt's arrival does not
     * answer it)? pmd-online's dialogs use true.
     * @default false
     */
    confirmRequiresFreshPress: boolean;
}

export const DEFAULT_LIB_GAMEPAD_CONFIG: Readonly<LibGamepadConfig> = {
    deadzone: 0.15,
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
