import { PLATFORM_ID, signal } from '@angular/core';
import type { Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LibGamepadService } from '../lib-gamepad.service';
import { LibGamepadInputDevice } from '../lib-gamepad.types';
import { LIB_GAMEPAD_HAPTIC_PRESETS, LibGamepadHapticsService } from './lib-gamepad-haptics.service';

/** A pad with fake actuators: `dual` is `vibrationActuator.playEffect`, `pulse` is `hapticActuators[0].pulse`. */
function pad(
    index: number,
    {
        dual,
        pulse,
        connected = true,
    }: { dual?: ReturnType<typeof vi.fn>; pulse?: ReturnType<typeof vi.fn>; connected?: boolean } = {},
): Gamepad {
    return {
        index,
        id: `pad ${index}`,
        connected,
        vibrationActuator: dual ? { playEffect: dual } : null,
        hapticActuators: pulse ? [{ pulse }] : [],
    } as unknown as Gamepad;
}

const effect = () => vi.fn(() => Promise.resolve('complete'));

/** What `navigator.getGamepads()` hands back; undefined removes the Gamepad API. */
let pads: (Gamepad | null)[] | undefined = [];
let now = 1000;
const activePadIndex = signal<number | null>(0);
const lastDevice = signal(LibGamepadInputDevice.GAMEPAD);

const originalGetGamepads = Object.getOwnPropertyDescriptor(navigator, 'getGamepads');

function setup(providers: Provider[] = []): LibGamepadHapticsService {
    TestBed.configureTestingModule({
        providers: [
            { provide: LibGamepadService, useValue: { activePadIndex, lastDevice } },
            ...providers,
        ],
    });
    return TestBed.inject(LibGamepadHapticsService);
}

beforeEach(() => {
    pads = [];
    now = 1000;
    activePadIndex.set(0);
    lastDevice.set(LibGamepadInputDevice.GAMEPAD);
    Object.defineProperty(navigator, 'getGamepads', {
        configurable: true,
        get: () => (pads === undefined ? undefined : () => pads),
    });
    vi.spyOn(performance, 'now').mockImplementation(() => now);
});

afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
    if (originalGetGamepads) Object.defineProperty(navigator, 'getGamepads', originalGetGamepads);
    else Reflect.deleteProperty(navigator, 'getGamepads');
});

describe('LibGamepadHapticsService — targeting', () => {
    it('plays a dual-rumble on the active pad, not the others', () => {
        const first = effect();
        const second = effect();
        pads = [pad(0, { dual: first }), pad(1, { dual: second })];
        activePadIndex.set(1);
        const haptics = setup();

        expect(haptics.rumble({ strong: 0.5, weak: 0.25, durationMs: 120 })).toBe(true);

        expect(first).not.toHaveBeenCalled();
        expect(second).toHaveBeenCalledExactlyOnceWith('dual-rumble', {
            duration: 120,
            strongMagnitude: 0.5,
            weakMagnitude: 0.25,
        });
    });

    it('finds the active pad by Gamepad.index, not its position in the list', () => {
        const dual = effect();
        pads = [null, null, pad(2, { dual })];
        activePadIndex.set(2);

        expect(setup().rumble({ strong: 1, weak: 1, durationMs: 50 })).toBe(true);
        expect(dual).toHaveBeenCalledOnce();
    });

    it('plays each preset as defined', () => {
        const dual = effect();
        pads = [pad(0, { dual })];
        const haptics = setup();

        for (const name of ['tap', 'confirm', 'error', 'heavy'] as const) {
            now += 1000;
            expect(haptics.play(name)).toBe(true);
            const { strong, weak, durationMs } = LIB_GAMEPAD_HAPTIC_PRESETS[name];
            expect(dual).toHaveBeenLastCalledWith('dual-rumble', {
                duration: durationMs,
                strongMagnitude: strong,
                weakMagnitude: weak,
            });
        }
        expect(dual).toHaveBeenCalledTimes(4);
    });

    it('clamps strengths to 0–1 and the duration to 5 s', () => {
        const dual = effect();
        pads = [pad(0, { dual })];

        setup().rumble({ strong: 3, weak: -1, durationMs: 60_000 });

        expect(dual).toHaveBeenCalledWith('dual-rumble', { duration: 5000, strongMagnitude: 1, weakMagnitude: 0 });
    });
});

describe('LibGamepadHapticsService — fallback', () => {
    it('pulses hapticActuators[0] at the stronger motor when there is no vibrationActuator', () => {
        const pulse = effect();
        pads = [pad(0, { pulse })];

        expect(setup().rumble({ strong: 0.3, weak: 0.7, durationMs: 90 })).toBe(true);

        expect(pulse).toHaveBeenCalledExactlyOnceWith(0.7, 90);
    });

    it('prefers vibrationActuator when a pad has both', () => {
        const dual = effect();
        const pulse = effect();
        pads = [pad(0, { dual, pulse })];

        setup().play('tap');

        expect(dual).toHaveBeenCalledOnce();
        expect(pulse).not.toHaveBeenCalled();
    });

    it('swallows a refused effect', async () => {
        const dual = vi.fn(() => Promise.reject(new DOMException('no activation', 'NotAllowedError')));
        pads = [pad(0, { dual })];

        expect(setup().play('confirm')).toBe(true);
        // An unhandled rejection would fail the run.
        await Promise.resolve();
    });
});

describe('LibGamepadHapticsService — does nothing', () => {
    it('on a pad with neither API', () => {
        pads = [pad(0)];
        expect(setup().play('heavy')).toBe(false);
    });

    it('without the Gamepad API', () => {
        pads = undefined;
        expect(setup().play('heavy')).toBe(false);
    });

    it('with no active pad, or one that is gone', () => {
        const dual = effect();
        pads = [pad(0, { dual, connected: false })];
        const haptics = setup();

        expect(haptics.play('tap')).toBe(false);
        activePadIndex.set(null);
        expect(haptics.play('tap')).toBe(false);
        activePadIndex.set(3);
        expect(haptics.play('tap')).toBe(false);
        expect(dual).not.toHaveBeenCalled();
    });

    it('when the last input came from the keyboard', () => {
        const dual = effect();
        pads = [pad(0, { dual })];
        lastDevice.set(LibGamepadInputDevice.KEYBOARD);
        const haptics = setup();

        expect(haptics.play('confirm')).toBe(false);
        expect(dual).not.toHaveBeenCalled();

        lastDevice.set(LibGamepadInputDevice.GAMEPAD);
        expect(haptics.play('confirm')).toBe(true);
    });

    it('while enabled is false, and again once it is set back', () => {
        const dual = effect();
        pads = [pad(0, { dual })];
        const haptics = setup();
        expect(haptics.enabled()).toBe(true);

        haptics.enabled.set(false);
        expect(haptics.play('confirm')).toBe(false);
        expect(dual).not.toHaveBeenCalled();

        haptics.enabled.set(true);
        expect(haptics.play('confirm')).toBe(true);
        expect(dual).toHaveBeenCalledOnce();
    });

    it('for a zero or invalid duration', () => {
        const dual = effect();
        pads = [pad(0, { dual })];
        const haptics = setup();

        expect(haptics.rumble({ strong: 1, weak: 1, durationMs: 0 })).toBe(false);
        expect(haptics.rumble({ strong: 1, weak: 1, durationMs: Number.NaN })).toBe(false);
        expect(dual).not.toHaveBeenCalled();
    });

    it('when an actuator throws', () => {
        pads = [pad(0, { dual: vi.fn(() => { throw new Error('gone'); }) })];
        expect(setup().play('tap')).toBe(false);
    });

    it('on the server, without touching the Gamepad API', () => {
        const getGamepads = vi.fn(() => [pad(0, { dual: effect() })]);
        Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: getGamepads });

        expect(setup([{ provide: PLATFORM_ID, useValue: 'server' }]).play('heavy')).toBe(false);
        expect(getGamepads).not.toHaveBeenCalled();
    });
});

describe('LibGamepadHapticsService — throttle', () => {
    it('drops calls while the previous effect plays, then plays again', () => {
        const dual = effect();
        pads = [pad(0, { dual })];
        const haptics = setup();

        expect(haptics.play('heavy')).toBe(true); // 250 ms
        now += 100;
        expect(haptics.play('tap')).toBe(false);
        now += 149;
        expect(haptics.play('heavy')).toBe(false);
        now += 1;
        expect(haptics.play('tap')).toBe(true);
        expect(dual).toHaveBeenCalledTimes(2);
    });

    it('holds a short effect to one per 100 ms, so an auto-repeat cannot stack', () => {
        const dual = effect();
        pads = [pad(0, { dual })];
        const haptics = setup();

        // A held repeat firing every 25 ms for a second.
        for (let t = 0; t < 1000; t += 25) {
            haptics.play('tap'); // 40 ms
            now += 25;
        }

        expect(dual).toHaveBeenCalledTimes(10);
    });

    it('does not spend the window on a call that played nothing', () => {
        const dual = effect();
        pads = [pad(0, { dual })];
        const haptics = setup();

        haptics.enabled.set(false);
        haptics.play('heavy');
        haptics.enabled.set(true);

        expect(haptics.play('tap')).toBe(true);
    });
});
