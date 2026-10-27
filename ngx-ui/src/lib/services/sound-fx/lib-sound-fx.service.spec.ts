import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LibSoundFxPlayer } from './lib-sound-fx.service';
import { LibSoundFxService, provideLibSoundFx } from './lib-sound-fx.service';

/**
 * A Web Audio context the way a background tab leaves one: `start()` calls
 * are accepted while suspended and all land on the frozen `currentTime`,
 * then play together on `resume()`. That pile-up is the bug the hidden-page
 * drop exists to prevent.
 */
class FakeContext {
    state: 'running' | 'suspended' = 'running';
    currentTime = 0;
    readonly masterGain = { value: 1 };
    /** Every source started: when it was scheduled, and the gain it plays at. */
    readonly started: { when: number; gain: number }[] = [];

    start(volume: number): void {
        this.started.push({ when: this.currentTime, gain: volume * this.masterGain.value });
    }
}

function setVisibility(state: DocumentVisibilityState): void {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
    document.dispatchEvent(new Event('visibilitychange'));
}

describe('LibSoundFxService', () => {
    let ctx: FakeContext;
    let player: ReturnType<typeof vi.fn<LibSoundFxPlayer>>;
    let service: LibSoundFxService;

    beforeEach(() => {
        vi.useFakeTimers();
        ctx = new FakeContext();
        ctx.masterGain.value = 0.3;
        player = vi.fn<LibSoundFxPlayer>((_sound, opts) => ctx.start(opts?.volume ?? 1));
        TestBed.configureTestingModule({ providers: [provideLibSoundFx(player)] });
        service = TestBed.inject(LibSoundFxService);
        setVisibility('visible');
    });

    afterEach(() => {
        delete (document as unknown as Record<string, unknown>)['visibilityState'];
        vi.useRealTimers();
    });

    it('plays through the player at the volume asked for while the page is visible', () => {
        service.play('menuSelect', { volume: 0.5 });

        expect(player).toHaveBeenCalledExactlyOnceWith('menuSelect', { volume: 0.5 });
        expect(ctx.started).toEqual([{ when: 0, gain: 0.5 * 0.3 }]);
    });

    it('drops sounds asked for while the page is hidden instead of queueing them', () => {
        setVisibility('hidden');
        ctx.state = 'suspended';
        for (let i = 0; i < 20; i++) service.play('abilityHit', { volume: 0.4 });

        expect(player).not.toHaveBeenCalled();
        expect(ctx.started).toEqual([]);
    });

    it('does not burst when the page comes back, and the next sound plays alone at the set level', () => {
        setVisibility('hidden');
        ctx.state = 'suspended';
        for (let i = 0; i < 20; i++) service.play('abilityHit', { volume: 0.4 });

        ctx.state = 'running';
        ctx.currentTime = 12;
        setVisibility('visible');
        vi.advanceTimersByTime(5_000);
        expect(ctx.started).toEqual([]);

        service.play('abilityHit', { volume: 0.4 });
        expect(ctx.started).toEqual([{ when: 12, gain: 0.4 * 0.3 }]);
    });

    it('still plays while the page is visible but the window is not focused', () => {
        window.dispatchEvent(new Event('blur'));
        service.play('menuSelect');

        expect(player).toHaveBeenCalledOnce();
    });

    it('keeps a throwing player from reaching the caller', () => {
        player.mockImplementation(() => {
            throw new Error('Audio key not found in cache');
        });
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

        expect(() => service.play('missing')).not.toThrow();
        warn.mockRestore();
    });
});
