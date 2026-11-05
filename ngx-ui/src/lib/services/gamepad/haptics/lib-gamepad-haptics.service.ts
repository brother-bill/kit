import type { WritableSignal } from '@angular/core';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { LibGamepadService } from '../lib-gamepad.service';
import { LibGamepadInputDevice } from '../lib-gamepad.types';

/** One rumble: the two motors' strengths (0–1) and how long they run. */
export interface LibGamepadRumble {
    /** The low-frequency (heavy) motor, 0–1. */
    strong: number;
    /** The high-frequency (light) motor, 0–1. */
    weak: number;
    durationMs: number;
}

export type LibGamepadHapticPreset = 'tap' | 'confirm' | 'error' | 'heavy';

/**
 * The named rumbles `play()` knows. `confirm` is pmd-online's fishing catch
 * (`lakeside-view.component.ts`), the only rumble it had; the rest are
 * scaled around it.
 */
export const LIB_GAMEPAD_HAPTIC_PRESETS: Readonly<Record<LibGamepadHapticPreset, Readonly<LibGamepadRumble>>> = {
    tap: { strong: 0, weak: 0.35, durationMs: 40 },
    confirm: { strong: 0.6, weak: 0.4, durationMs: 80 },
    error: { strong: 0.8, weak: 0.2, durationMs: 160 },
    heavy: { strong: 1, weak: 0.7, durationMs: 250 },
};

/**
 * However short an effect, the next one waits at least this long, so an
 * auto-repeat cannot turn into a continuous buzz.
 */
const MIN_GAP_MS = 100;
/** Chrome refuses a `dual-rumble` longer than this. */
const MAX_DURATION_MS = 5000;

/**
 * The haptics a pad may have. Typed loosely on purpose: `vibrationActuator`
 * is missing or null on many pads and browsers, and `hapticActuators` (the
 * older Firefox API) is not in the DOM typings at all.
 */
interface HapticPad {
    vibrationActuator?: {
        playEffect?: (type: 'dual-rumble', params: GamepadEffectParameters) => Promise<unknown>;
    } | null;
    hapticActuators?: readonly ({ pulse?: (value: number, duration: number) => Promise<unknown> } | null)[];
}

/**
 * Rumble for the active pad (`LibGamepadService.activePadIndex`, the one
 * last touched).
 *
 * Plays through `vibrationActuator.playEffect('dual-rumble')`, falling back
 * to `hapticActuators[0].pulse` (one motor, at the stronger strength). Does
 * nothing, and never throws, on the server, without either API, with no pad
 * connected, when the last input came from the keyboard, or while `enabled`
 * is false.
 *
 * Throttled: a call made while the previous effect is still playing (and
 * for at least 100 ms after it started) is dropped, so a held, repeating
 * input cannot stack effects.
 */
@Injectable({ providedIn: 'root' })
export class LibGamepadHapticsService {
    private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
    private readonly gamepad = inject(LibGamepadService);

    /**
     * Whether rumbles play at all. Wire it to the app's own setting; the
     * library does not save it.
     */
    readonly enabled: WritableSignal<boolean> = signal(true);

    /** When the next effect may start (`performance.now()` time). */
    private quietUntil = 0;

    /** Play one of `LIB_GAMEPAD_HAPTIC_PRESETS`. */
    play(preset: LibGamepadHapticPreset): boolean {
        return this.rumble(LIB_GAMEPAD_HAPTIC_PRESETS[preset]);
    }

    /**
     * Rumble the active pad. Strengths are clamped to 0–1 and the duration
     * to 5 s. True when an effect was handed to the pad.
     */
    rumble({ strong, weak, durationMs }: LibGamepadRumble): boolean {
        if (!this.isBrowser || !this.enabled()) return false;
        if (this.gamepad.lastDevice() === LibGamepadInputDevice.KEYBOARD) return false;
        const duration = Math.min(Math.max(durationMs, 0), MAX_DURATION_MS);
        if (!(duration > 0)) return false;

        const now = performance.now();
        if (now < this.quietUntil) return false;

        const pad = this.activePad();
        if (!pad) return false;
        const strongMagnitude = clamp01(strong);
        const weakMagnitude = clamp01(weak);

        try {
            const playEffect = pad.vibrationActuator?.playEffect;
            if (typeof playEffect === 'function') {
                ignoreRejection(
                    playEffect.call(pad.vibrationActuator, 'dual-rumble', {
                        duration,
                        strongMagnitude,
                        weakMagnitude,
                    }),
                );
            } else {
                const actuator = pad.hapticActuators?.[0];
                const pulse = actuator?.pulse;
                if (typeof pulse !== 'function') return false;
                ignoreRejection(pulse.call(actuator, Math.max(strongMagnitude, weakMagnitude), duration));
            }
        } catch {
            // A pad that went away between the lookup and the call.
            return false;
        }

        this.quietUntil = now + Math.max(duration, MIN_GAP_MS);
        return true;
    }

    private activePad(): HapticPad | null {
        const index = this.gamepad.activePadIndex();
        if (index === null) return null;
        if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return null;
        const pad = Array.from(navigator.getGamepads()).find(p => p?.index === index);
        return pad?.connected ? (pad as HapticPad) : null;
    }
}

function clamp01(value: number): number {
    return Number.isFinite(value) ? Math.min(Math.max(value, 0), 1) : 0;
}

/** A refused effect (no user activation yet, a hidden page) is not an error. */
function ignoreRejection(result: unknown): void {
    Promise.resolve(result).catch(() => undefined);
}
