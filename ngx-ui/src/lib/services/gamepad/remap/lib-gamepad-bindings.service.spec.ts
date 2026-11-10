import { PLATFORM_ID } from '@angular/core';
import type { Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { provideLibGamepad } from '../lib-gamepad.config';
import { LibGamepadService } from '../lib-gamepad.service';
import type {
    LibGamepadActionMapping,
    LibGamepadButtonEvent,
    LibGamepadInput,
} from '../lib-gamepad.types';
import { LibGamepadButton, LibGamepadInputDevice } from '../lib-gamepad.types';
import type { LibGamepadBindingsOptions } from './lib-gamepad-bindings.service';
import { LIB_STORAGE, LibMemoryStorage } from '../../../storage/lib-storage';
import {
    LIB_GAMEPAD_BINDINGS_STORAGE_KEY,
    LibGamepadBindingsService,
    provideLibGamepadBindings,
} from './lib-gamepad-bindings.service';

const { A, B, X, Y } = LibGamepadButton;

const DEFAULTS: Record<string, LibGamepadActionMapping> = {
    jump: { keyboard: ['z'], gamepad: { buttons: [A] } },
    attack: { keyboard: ['j'], gamepad: { buttons: [X] } },
    back: { keyboard: ['Backspace'], gamepad: { buttons: [B] }, repeat: false },
    up: {
        keyboard: ['ArrowUp'],
        gamepad: { buttons: [LibGamepadButton.DPAD_UP], stick: ['left-up'] },
    },
};

/** A synthetic standard-mapping pad (jsdom has no Gamepad API). */
function pad({
    pressed = [],
    axes = [0, 0, 0, 0],
}: { pressed?: number[]; axes?: number[] } = {}): Gamepad {
    const buttons = Array.from({ length: 17 }, (_, i) => ({
        pressed: pressed.includes(i),
        touched: false,
        value: 0,
    }));
    return {
        id: 'Xbox (STANDARD GAMEPAD)',
        index: 0,
        connected: true,
        mapping: 'standard',
        timestamp: 0,
        axes,
        buttons,
    } as unknown as Gamepad;
}

let pads: Gamepad[] = [];
const queued = new Map<number, FrameRequestCallback>();
let nextFrameId = 0;

const originals = {
    getGamepads: Object.getOwnPropertyDescriptor(navigator, 'getGamepads'),
    requestAnimationFrame: Object.getOwnPropertyDescriptor(window, 'requestAnimationFrame'),
    cancelAnimationFrame: Object.getOwnPropertyDescriptor(window, 'cancelAnimationFrame'),
};

function restore(target: object, key: string, descriptor: PropertyDescriptor | undefined): void {
    if (descriptor) Object.defineProperty(target, key, descriptor);
    else Reflect.deleteProperty(target, key);
}

/** Show the service this pad state, and run one frame. */
function padState(state: Parameters<typeof pad>[0]): void {
    pads = [pad(state)];
    const callbacks = [...queued.values()];
    queued.clear();
    for (const cb of callbacks) cb(performance.now());
}

const key = (type: 'keydown' | 'keyup', k: string) => {
    const event = new KeyboardEvent(type, { key: k, bubbles: true, cancelable: true });
    document.body.dispatchEvent(event);
    return event;
};
const tap = (k: string) => [key('keydown', k), key('keyup', k)] as const;

const keyInput = (k: string): LibGamepadInput => ({ kind: 'key', key: k });
const buttonInput = (button: number): LibGamepadInput => ({ kind: 'button', button });

let storage: LibMemoryStorage;

/** Timers and the clock; animation frames stay the spec's own (`padState`). */
const useFakeTimers = () =>
    vi.useFakeTimers({
        toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
    });

function setup(options: Partial<LibGamepadBindingsOptions> = {}, providers: Provider[] = []) {
    TestBed.configureTestingModule({
        providers: [
            provideLibGamepadBindings({ defaults: DEFAULTS, storage, ...options }),
            ...providers,
        ],
    });
    const gamepad = TestBed.inject(LibGamepadService);
    const bindings = TestBed.inject(LibGamepadBindingsService);
    const events: LibGamepadButtonEvent[] = [];
    gamepad.buttonEvents().subscribe(e => events.push(e));
    // Start the frame loop on a connected pad, as a real page would.
    padState({});
    return {
        gamepad,
        bindings,
        events,
        downs: (action: string) =>
            events.filter(e => e.action === action && e.type === 'down').length,
    };
}

function saved(key = LIB_GAMEPAD_BINDINGS_STORAGE_KEY): unknown {
    const raw = storage.getItem(key);
    return raw === null ? null : JSON.parse(raw);
}

beforeEach(() => {
    storage = new LibMemoryStorage();
    pads = [];
    queued.clear();
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => pads });
    Object.defineProperty(window, 'requestAnimationFrame', {
        configurable: true,
        value: (cb: FrameRequestCallback) => {
            queued.set(++nextFrameId, cb);
            return nextFrameId;
        },
    });
    Object.defineProperty(window, 'cancelAnimationFrame', {
        configurable: true,
        value: (id: number) => queued.delete(id),
    });
});

afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
    restore(navigator, 'getGamepads', originals.getGamepads);
    restore(window, 'requestAnimationFrame', originals.requestAnimationFrame);
    restore(window, 'cancelAnimationFrame', originals.cancelAnimationFrame);
});

describe('LibGamepadBindingsService — layering', () => {
    it('starts at the defaults, and registers nothing until asked', () => {
        const { gamepad, bindings } = setup();
        expect(bindings.actions).toEqual(['jump', 'attack', 'back', 'up']);
        expect(bindings.binding('jump')).toEqual(DEFAULTS['jump']);
        expect(bindings.customized()).toBe(false);
        expect(gamepad.bindings().size).toBe(0);
    });

    it('register() makes every declared action live under its current mapping', () => {
        const { gamepad, bindings, downs } = setup();
        bindings.register();
        expect([...gamepad.bindings().keys()]).toEqual(['jump', 'attack', 'back', 'up']);
        tap('z');
        expect(downs('jump')).toBe(1);
        bindings.bind('jump', keyInput('k'));
        tap('z');
        tap('k');
        expect(downs('jump')).toBe(2);
    });

    it('layers an override over the defaults one device at a time, keeping the other side and the repeat', () => {
        const { bindings } = setup();
        bindings.bind('back', buttonInput(Y));
        expect(bindings.binding('back')).toEqual({
            keyboard: ['Backspace'],
            gamepad: { buttons: [Y], stick: [] },
            repeat: false,
        });
        expect(bindings.overrides().get('back')).toEqual({ gamepad: { buttons: [Y], stick: [] } });
        expect(bindings.customized()).toBe(true);
    });

    it('re-registers a live action on a remap, so the core bindings (and glyphs) follow', () => {
        const { gamepad, bindings, downs } = setup();
        bindings.register('attack');
        bindings.bind('attack', keyInput('K'));
        expect(gamepad.bindings().get('attack')?.keyboard).toEqual(['k']);
        tap('j');
        tap('k');
        expect(downs('attack')).toBe(1);
    });

    it('leaves an action that is not live unregistered', () => {
        const { gamepad, bindings } = setup();
        bindings.register('attack');
        gamepad.unregisterAction('attack');
        bindings.bind('attack', keyInput('k'));
        bindings.bind('jump', keyInput('l'));
        expect(gamepad.bindings().size).toBe(0);
    });

    it('applies saved overrides to actions registered before it existed', () => {
        storage.setItem(
            LIB_GAMEPAD_BINDINGS_STORAGE_KEY,
            JSON.stringify({ v: 1, actions: { jump: { keyboard: ['w'] } } }),
        );
        TestBed.configureTestingModule({
            providers: [provideLibGamepadBindings({ defaults: DEFAULTS, storage })],
        });
        const gamepad = TestBed.inject(LibGamepadService);
        gamepad.registerAction('jump', DEFAULTS['jump']);
        TestBed.inject(LibGamepadBindingsService);
        expect(gamepad.bindings().get('jump')?.keyboard).toEqual(['w']);
    });

    it('drops an override that puts the defaults back', () => {
        const { bindings } = setup();
        bindings.bind('attack', keyInput('k'));
        bindings.bind('attack', keyInput('J'));
        expect(bindings.overrides().size).toBe(0);
        expect(bindings.customized()).toBe(false);
    });

    it('refuses an action with no declared defaults', () => {
        const { bindings } = setup();
        expect(() => bindings.bind('dance', keyInput('d'))).toThrow(
            /"dance" has no declared defaults/,
        );
        expect(() => bindings.register('dance')).toThrow(/"dance"/);
        expect(bindings.binding('dance')).toBeUndefined();
    });
});

describe('LibGamepadBindingsService — capture', () => {
    it('captures the next key, lower-cased, and swallows it and its release', async () => {
        const { bindings, events } = setup();
        bindings.register();
        const captured = bindings.captureNext();
        const [down, up] = tap('Backspace');
        expect(await captured).toEqual(keyInput('backspace'));
        expect(events).toEqual([]);
        expect(down.defaultPrevented).toBe(true);
        expect(up.defaultPrevented).toBe(true);
        // Capture is over: the key is the action's again.
        tap('Backspace');
        expect(events.map(e => `${e.action}:${e.type}`)).toEqual(['back:down', 'back:up']);
    });

    it('captures the next pad button, and swallows its release', async () => {
        const { bindings, events } = setup();
        bindings.register();
        const captured = bindings.captureNext({ device: LibGamepadInputDevice.GAMEPAD });
        padState({ pressed: [B] });
        expect(await captured).toEqual(buttonInput(B));
        padState({});
        expect(events).toEqual([]);
    });

    it('captures a stick direction', async () => {
        const { bindings, events } = setup();
        bindings.register();
        const captured = bindings.captureNext({ device: LibGamepadInputDevice.GAMEPAD });
        padState({ axes: [0, -0.9, 0, 0] });
        expect(await captured).toEqual({ kind: 'stick', stick: 'left-up' });
        padState({});
        expect(events).toEqual([]);
    });

    it('a captured stick direction binds the action', async () => {
        const { bindings, downs } = setup();
        bindings.register();
        const captured = bindings.captureNext({ device: LibGamepadInputDevice.GAMEPAD });
        padState({ axes: [0.9, 0, 0, 0] });
        bindings.bind('attack', (await captured)!);
        padState({});
        padState({ axes: [0.9, 0, 0, 0] });
        expect(downs('attack')).toBe(1);
    });

    it('takes only the asked device, swallowing the other', async () => {
        const { bindings, events } = setup();
        bindings.register();
        const captured = bindings.captureNext({ device: LibGamepadInputDevice.KEYBOARD });
        padState({ pressed: [A] });
        padState({});
        tap('q');
        expect(await captured).toEqual(keyInput('q'));
        expect(events).toEqual([]);
    });

    it('Esc cancels, on any device, and fires nothing', async () => {
        const { bindings, events } = setup({
            defaults: { ...DEFAULTS, back: { keyboard: ['Escape'] } },
        });
        bindings.register();
        const captured = bindings.captureNext({ device: LibGamepadInputDevice.GAMEPAD });
        const [down] = tap('Escape');
        expect(await captured).toBeNull();
        expect(down.defaultPrevented).toBe(true);
        expect(events).toEqual([]);
    });

    it('Tab cancels and goes through, so capture is no keyboard trap', async () => {
        const { bindings } = setup();
        const captured = bindings.captureNext();
        const [down] = tap('Tab');
        expect(await captured).toBeNull();
        expect(down.defaultPrevented).toBe(false);
    });

    it('an abort signal cancels', async () => {
        const { bindings } = setup();
        const controller = new AbortController();
        const captured = bindings.captureNext({ signal: controller.signal });
        controller.abort();
        expect(await captured).toBeNull();
        expect(await bindings.captureNext({ signal: controller.signal })).toBeNull();
    });

    it('a second capture cancels the first', async () => {
        const { bindings } = setup();
        const first = bindings.captureNext();
        const second = bindings.captureNext();
        tap('q');
        expect(await first).toBeNull();
        expect(await second).toEqual(keyInput('q'));
    });

    it('does not capture the press that opened it: held, or within the confirm grace', async () => {
        useFakeTimers();
        const { gamepad, bindings, events } = setup({}, [
            provideLibGamepad({ confirmGraceMs: 250 }),
        ]);
        bindings.register();
        vi.advanceTimersByTime(250); // past registration's own grace
        // A held: the menu's confirm opened capture.
        padState({ pressed: [A] });
        const captured = bindings.captureNext();
        padState({ pressed: [A] });
        padState({});
        // A key landing in the grace (a listener that ran before the service's) is swallowed too.
        tap('j');
        vi.advanceTimersByTime(250);
        tap('l');
        expect(await captured).toEqual(keyInput('l'));
        expect(events.map(e => `${e.action}:${e.type}`)).toEqual(['jump:down', 'jump:up']);
        expect(gamepad.heldActions().size).toBe(0);
    });

    it('stops a running repeat, and the action does not repeat during capture', () => {
        useFakeTimers();
        const { bindings, downs } = setup();
        bindings.register();
        key('keydown', 'ArrowUp');
        vi.advanceTimersByTime(300);
        expect(downs('up')).toBe(2);
        void bindings.captureNext();
        vi.advanceTimersByTime(1000);
        expect(downs('up')).toBe(2);
    });

    it('resolves null on the server', async () => {
        const { bindings } = setup({}, [{ provide: PLATFORM_ID, useValue: 'server' }]);
        expect(await bindings.captureNext()).toBeNull();
    });
});

describe('LibGamepadBindingsService — conflicts', () => {
    it('finds the actions already on an input', () => {
        const { bindings } = setup();
        expect(bindings.findConflicts('jump', keyInput('J'))).toEqual([
            { action: 'attack', input: keyInput('j') },
        ]);
        expect(bindings.findConflicts('jump', buttonInput(X))).toEqual([
            { action: 'attack', input: buttonInput(X) },
        ]);
        expect(bindings.findConflicts('jump', buttonInput(Y))).toEqual([]);
        expect(bindings.findConflicts('jump', { kind: 'stick', stick: 'left-up' })).toEqual([
            { action: 'up', input: { kind: 'stick', stick: 'left-up' } },
        ]);
    });

    it('resolves by swapping: the other action takes what this one gave up', () => {
        const { bindings, downs } = setup();
        bindings.register();
        const result = bindings.bind('jump', buttonInput(X));
        expect(result).toEqual({
            conflicts: [{ action: 'attack', input: buttonInput(X) }],
            swapped: true,
        });
        expect(bindings.binding('jump')?.gamepad?.buttons).toEqual([X]);
        expect(bindings.binding('attack')?.gamepad?.buttons).toEqual([A]);
        padState({ pressed: [X] });
        padState({ pressed: [A] });
        expect(downs('jump')).toBe(1);
        expect(downs('attack')).toBe(1);
        expect(saved()).toEqual({
            v: 1,
            actions: {
                jump: { gamepad: { buttons: [X], stick: [] } },
                attack: { gamepad: { buttons: [A], stick: [] } },
            },
        });
    });

    it('swap: false keeps the overlap and reports it', () => {
        const { bindings } = setup();
        const result = bindings.bind('jump', keyInput('j'), { swap: false });
        expect(result).toEqual({
            conflicts: [{ action: 'attack', input: keyInput('j') }],
            swapped: false,
        });
        expect(bindings.binding('attack')?.keyboard).toEqual(['j']);
        expect(bindings.binding('jump')?.keyboard).toEqual(['j']);
    });

    it('only within a group: actions never live together may share an input', () => {
        const { bindings } = setup({
            groups: [
                ['jump', 'up'],
                ['attack', 'back'],
            ],
        });
        expect(bindings.findConflicts('jump', keyInput('j'))).toEqual([]);
        expect(bindings.findConflicts('jump', keyInput('arrowup'))).toEqual([
            { action: 'up', input: keyInput('arrowup') },
        ]);
    });

    it('an overlap the defaults already have is no conflict', () => {
        const { bindings } = setup({
            defaults: {
                ...DEFAULTS,
                confirm: { keyboard: ['Enter'] },
                talk: { keyboard: ['Enter'] },
            },
        });
        bindings.bind('talk', keyInput('t'));
        expect(bindings.findConflicts('talk', keyInput('enter'))).toEqual([]);
        expect(bindings.bind('talk', keyInput('enter')).conflicts).toEqual([]);
        expect(bindings.binding('confirm')?.keyboard).toEqual(['Enter']);
    });
});

describe('LibGamepadBindingsService — set', () => {
    it('replaces the sides it is given outright, and keeps the rest', () => {
        const { bindings } = setup();
        bindings.set('jump', { keyboard: ['K', 'space'] });
        expect(bindings.binding('jump')).toEqual({ keyboard: ['k', 'space'], gamepad: { buttons: [A] } });
        bindings.set('jump', { gamepad: { buttons: [Y, B], stick: [] } });
        expect(bindings.binding('jump')).toEqual({
            keyboard: ['k', 'space'],
            gamepad: { buttons: [Y, B], stick: [] },
        });
        expect(saved()).toEqual({
            v: 1,
            actions: { jump: { keyboard: ['k', 'space'], gamepad: { buttons: [Y, B], stick: [] } } },
        });
    });

    it('does no conflict handling: an overlap stays, for the caller to have refused', () => {
        const { bindings } = setup();
        bindings.set('jump', { keyboard: ['j'] });
        expect(bindings.binding('attack')?.keyboard).toEqual(['j']);
        expect(bindings.binding('jump')?.keyboard).toEqual(['j']);
    });

    it('keeps an emptied side, and drops an override that puts the defaults back', () => {
        const { bindings } = setup();
        bindings.set('attack', { gamepad: { buttons: [], stick: [] } });
        expect(bindings.binding('attack')?.gamepad).toEqual({ buttons: [], stick: [] });
        bindings.set('attack', { gamepad: { buttons: [X], stick: [] } });
        expect(bindings.customized()).toBe(false);
        expect(saved()).toEqual({ v: 1, actions: {} });
    });

    it('re-registers a live action', () => {
        const { gamepad, bindings } = setup();
        bindings.register('jump');
        bindings.set('jump', { keyboard: ['k'] });
        expect(gamepad.bindings().get('jump')?.keyboard).toEqual(['k']);
    });

    it('refuses an action with no declared defaults', () => {
        const { bindings } = setup();
        expect(() => bindings.set('dance', { keyboard: ['d'] })).toThrow(/"dance"/);
    });
});

describe('LibGamepadBindingsService — syncCore: false', () => {
    it('never touches a same-named core action on a remap or reset', () => {
        const { gamepad, bindings, downs } = setup({ syncCore: false });
        // The app's own registration: the pad side only.
        gamepad.registerAction('jump', { gamepad: { buttons: [A] } });
        bindings.set('jump', { keyboard: ['k'] });
        bindings.bind('jump', buttonInput(Y));
        bindings.reset('jump');
        expect(gamepad.bindings().get('jump')).toEqual({ gamepad: { buttons: [A] } });
        tap('k');
        tap('z');
        expect(downs('jump')).toBe(0);
    });

    it('nor applies saved overrides to one at start', () => {
        storage.setItem(
            LIB_GAMEPAD_BINDINGS_STORAGE_KEY,
            JSON.stringify({ v: 1, actions: { jump: { keyboard: ['w'] } } }),
        );
        TestBed.configureTestingModule({
            providers: [provideLibGamepadBindings({ defaults: DEFAULTS, storage, syncCore: false })],
        });
        const gamepad = TestBed.inject(LibGamepadService);
        gamepad.registerAction('jump', { gamepad: { buttons: [A] } });
        const bindings = TestBed.inject(LibGamepadBindingsService);
        expect(bindings.binding('jump')?.keyboard).toEqual(['w']);
        expect(gamepad.bindings().get('jump')).toEqual({ gamepad: { buttons: [A] } });
    });

    it('still registers on request', () => {
        const { gamepad, bindings } = setup({ syncCore: false });
        bindings.register('attack');
        expect(gamepad.bindings().get('attack')).toEqual(DEFAULTS['attack']);
    });
});

describe('LibGamepadBindingsService — reset', () => {
    it('resets one action', () => {
        const { gamepad, bindings } = setup();
        bindings.register();
        bindings.bind('jump', keyInput('k'));
        bindings.bind('attack', keyInput('l'));
        bindings.reset('jump');
        expect(bindings.binding('jump')).toEqual(DEFAULTS['jump']);
        expect(gamepad.bindings().get('jump')?.keyboard).toEqual(['z']);
        expect(bindings.binding('attack')?.keyboard).toEqual(['l']);
        expect(saved()).toEqual({ v: 1, actions: { attack: { keyboard: ['l'] } } });
    });

    it('resets every action', () => {
        const { gamepad, bindings } = setup();
        bindings.register();
        bindings.bind('jump', keyInput('k'));
        bindings.bind('attack', buttonInput(Y));
        bindings.reset();
        expect(bindings.customized()).toBe(false);
        expect(gamepad.bindings().get('attack')?.gamepad?.buttons).toEqual([X]);
        expect(saved()).toEqual({ v: 1, actions: {} });
    });
});

describe('LibGamepadBindingsService — saving', () => {
    it('round-trips through storage under the configured key', () => {
        const { bindings } = setup({ storageKey: 'my-game:bindings' });
        bindings.bind('jump', keyInput('k'));
        bindings.bind('up', { kind: 'stick', stick: 'right-up' });
        bindings.bind('back', keyInput('x'));
        bindings.bind('back', buttonInput(Y));
        expect(storage.getItem(LIB_GAMEPAD_BINDINGS_STORAGE_KEY)).toBeNull();

        TestBed.resetTestingModule();
        const reloaded = setup({ storageKey: 'my-game:bindings' }).bindings;
        expect(reloaded.overrides()).toEqual(bindings.overrides());
        expect(reloaded.binding('up')?.gamepad).toEqual({ buttons: [], stick: ['right-up'] });
        expect(reloaded.binding('back')).toEqual({
            keyboard: ['x'],
            gamepad: { buttons: [Y], stick: [] },
            repeat: false,
        });
    });

    it('keeps a deliberately emptied side', () => {
        storage.setItem(
            LIB_GAMEPAD_BINDINGS_STORAGE_KEY,
            JSON.stringify({ v: 1, actions: { attack: { keyboard: [] } } }),
        );
        const { bindings } = setup();
        expect(bindings.binding('attack')?.keyboard).toEqual([]);
    });

    it('drops unknown actions and any side that is not wholly valid', () => {
        storage.setItem(
            LIB_GAMEPAD_BINDINGS_STORAGE_KEY,
            JSON.stringify({
                v: 1,
                actions: {
                    dance: { keyboard: ['d'] },
                    jump: { keyboard: ['k', 7], gamepad: { buttons: [Y] } },
                    attack: { keyboard: ['l'], gamepad: { buttons: [1.5] } },
                    up: { gamepad: { stick: ['left-sideways'] } },
                    back: 'nope',
                },
            }),
        );
        const { bindings } = setup();
        expect([...bindings.overrides().keys()]).toEqual(['jump', 'attack']);
        expect(bindings.binding('jump')).toEqual({
            keyboard: ['z'],
            gamepad: { buttons: [Y], stick: [] },
        });
        expect(bindings.binding('attack')).toEqual({ keyboard: ['l'], gamepad: { buttons: [X] } });
        expect(bindings.binding('up')).toEqual(DEFAULTS['up']);
    });

    it.each([
        ['not JSON', '{oops'],
        ['an old version', JSON.stringify({ v: 0, actions: { jump: { keyboard: ['k'] } } })],
        ['a future version', JSON.stringify({ v: 2, actions: { jump: { keyboard: ['k'] } } })],
        [
            'pmd-online’s unversioned shape',
            JSON.stringify({ actions: { jump: { keys: ['k'], buttons: [Y] } } }),
        ],
        ['an array', '[]'],
        ['null', 'null'],
    ])('falls back to the defaults on %s', (_, raw) => {
        storage.setItem(LIB_GAMEPAD_BINDINGS_STORAGE_KEY, raw);
        const { bindings } = setup();
        expect(bindings.customized()).toBe(false);
        expect(bindings.binding('jump')).toEqual(DEFAULTS['jump']);
        bindings.bind('jump', keyInput('k'));
        expect(saved()).toEqual({ v: 1, actions: { jump: { keyboard: ['k'] } } });
    });

    it('saves through LIB_STORAGE when no storage option is given', () => {
        const shared = new LibMemoryStorage();
        const { bindings } = setup({ storage: undefined }, [
            { provide: LIB_STORAGE, useValue: shared },
        ]);
        bindings.bind('jump', keyInput('k'));
        expect(JSON.parse(shared.getItem(LIB_GAMEPAD_BINDINGS_STORAGE_KEY)!)).toEqual({
            v: 1,
            actions: { jump: { keyboard: ['k'] } },
        });
        expect(storage.getItem(LIB_GAMEPAD_BINDINGS_STORAGE_KEY)).toBeNull();
    });

    it('survives storage that throws', () => {
        const broken = {
            getItem: () => {
                throw new Error('blocked');
            },
            setItem: () => {
                throw new Error('full');
            },
        };
        const { bindings } = setup({ storage: broken });
        bindings.bind('jump', keyInput('k'));
        expect(bindings.binding('jump')?.keyboard).toEqual(['k']);
    });
});
