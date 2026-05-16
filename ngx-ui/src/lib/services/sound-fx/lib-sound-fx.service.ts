import type { Provider} from '@angular/core';
import { InjectionToken, Injectable, inject, isDevMode } from '@angular/core';

/**
 * A consumer-supplied sound player. Receives a logical sound name and optional volume.
 * Implementations can plug into Phaser, Howler, Web Audio, etc.
 *
 * Returning a Promise is allowed but never awaited — the service is fire-and-forget.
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

@Injectable({ providedIn: 'root' })
export class LibSoundFxService {
    private readonly player = inject(LIB_SOUND_FX_PLAYER, { optional: true });
    private readonly warned = new Set<string>();

    play(sound: string, opts?: { volume?: number }): void {
        if (!this.player) {
            if (isDevMode()) {
                console.info(`[LibSoundFx] no player provided — skipping "${sound}"`);
            }
            return;
        }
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
