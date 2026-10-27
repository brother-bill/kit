import type { Provider } from '@angular/core';
import { DOCUMENT, InjectionToken, Injectable, inject, isDevMode } from '@angular/core';

/**
 * A consumer-supplied sound player. Receives a logical sound name and optional volume.
 * Implementations can plug into Phaser, Howler, Web Audio, etc.
 *
 * Returning a Promise is allowed but never awaited — the service is fire-and-forget.
 *
 * An implementation owns the app's mixer: it must route every sound through
 * the player's volume and mute settings (a gain node, a manager volume),
 * never straight to the output.
 */
export type LibSoundFxPlayer = (sound: string, opts?: { volume?: number }) => void;

export const LIB_SOUND_FX_PLAYER = new InjectionToken<LibSoundFxPlayer>('LIB_SOUND_FX_PLAYER');

/**
 * Provide a custom sound player for retro components (menu select, etc.).
 *
 * @example
 * ```ts
 * providers: [
 *   provideLibSoundFx((sound, opts) => sceneService.getCurrentScene()?.sound.play(sound, opts)),
 * ]
 * ```
 */
export function provideLibSoundFx(player: LibSoundFxPlayer): Provider {
    return { provide: LIB_SOUND_FX_PLAYER, useValue: player };
}

/**
 * Fire-and-forget UI sound effects.
 *
 * **Sounds asked for while the page is hidden are dropped, not deferred.**
 * A one-shot is feedback for something happening now; heard later it is
 * noise. Worse, a Web Audio backend whose context is suspended in the
 * background (Phaser suspends its own on blur, browsers may on hidden)
 * still accepts `start()` calls and schedules them all at the same frozen
 * `currentTime`, so on return every queued sound fires on the same sample.
 * Twenty overlapping copies sum to twenty times the level, clipping at full
 * scale whatever the volume sliders say (owner report, PMD Online
 * 2026-10-27). Dropping here means nothing reaches the player while the
 * page is hidden. Nothing is queued, so nothing bursts when it comes back.
 *
 * A page that is visible but not focused, such as a window on another
 * monitor, still plays.
 */
@Injectable({ providedIn: 'root' })
export class LibSoundFxService {
    private readonly player = inject(LIB_SOUND_FX_PLAYER, { optional: true });
    private readonly document = inject(DOCUMENT);
    private readonly warned = new Set<string>();

    play(sound: string, opts?: { volume?: number }): void {
        if (!this.player) {
            if (isDevMode()) {
                console.info(`[LibSoundFx] no player provided — skipping "${sound}"`);
            }
            return;
        }
        if (this.document.visibilityState === 'hidden') return;
        // Sound is a side effect — a missing audio key or a backend failure
        // must never crash the caller (e.g. the typewriter animation).
        try {
            this.player(sound, opts);
        } catch (err) {
            if (isDevMode() && !this.warned.has(sound)) {
                this.warned.add(sound);
                console.warn(`[LibSoundFx] player threw for "${sound}":`, err);
            }
        }
    }
}
