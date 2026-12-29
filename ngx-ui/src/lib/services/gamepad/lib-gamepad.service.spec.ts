import { PLATFORM_ID } from '@angular/core';
import type { Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_LIB_GAMEPAD_CONFIG, provideLibGamepad } from './lib-gamepad.config';
import { libGamepadDeviceFamily } from './lib-gamepad-family';
import { LibGamepadService } from './lib-gamepad.service';
import type { LibAnalogState, LibGamepadButtonEvent } from './lib-gamepad.types';
import { LibGamepadButton, LibGamepadInputDevice } from './lib-gamepad.types';

const XBOX = 'Xbox 360 Controller (XInput STANDARD GAMEPAD)';
const DUALSENSE = 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)';

/**
 * A synthetic W3C standard-mapping `Gamepad`: jsdom has no Gamepad API.
 * `pressed` lists the buttons down; `values` sets a button's travel (the
 * triggers); `count` is how many buttons it reports.
 */
function pad({
    index = 0,
    id = XBOX,
    pressed = [],
    axes = [0, 0, 0, 0],
    values = {},
    count = 17,
}: {
    index?: number;
    id?: string;
    pressed?: number[];
    axes?: number[];
    values?: Record<number, number>;
    count?: number;
} = {}): Gamepad {
    const buttons = Array.from({ length: count }, (_, i) => {
        const down = pressed.includes(i);
        return { pressed: down, touched: down, value: values[i] ?? (down ? 1 : 0) };
    });
    return { id, index, connected: true, mapping: 'standard', timestamp: 0, axes, buttons } as unknown as Gamepad;
}

/** What the browser would hand back from `navigator.getGamepads()`. */
let pads: (Gamepad | null)[] = [];
let hidden = false;
/** Queued animation-frame callbacks, run by `frame()`. */
const queued = new Map<number, FrameRequestCallback>();
let nextFrameId = 0;
const requestFrame = vi.fn((cb: FrameRequestCallback) => {
    queued.set(++nextFrameId, cb);
    return nextFrameId;
});
const cancelFrame = vi.fn((id: number) => {
    queued.delete(id);
});

const originals = {
    getGamepads: Object.getOwnPropertyDescriptor(navigator, 'getGamepads'),
    requestAnimationFrame: Object.getOwnPropertyDescriptor(window, 'requestAnimationFrame'),
    cancelAnimationFrame: Object.getOwnPropertyDescriptor(window, 'cancelAnimationFrame'),
    hidden: Object.getOwnPropertyDescriptor(document, 'hidden'),
};

function restore(target: object, key: string, descriptor: PropertyDescriptor | undefined): void {
    if (descriptor) Object.defineProperty(target, key, descriptor);
    else Reflect.deleteProperty(target, key);
}

function installGamepadApi(): void {
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => pads });
}

/** Run every queued animation frame once (the ones they queue wait for the next call). */
function frame(): void {
    const callbacks = [...queued.values()];
    queued.clear();
    for (const cb of callbacks) cb(performance.now());
}

function setHidden(value: boolean): void {
    hidden = value;
    document.dispatchEvent(new Event('visibilitychange'));
}

/** `start: false` leaves the service as constructed; otherwise a signal read starts it. */
function setup(providers: Provider[] = [], { start = true } = {}) {
    TestBed.configureTestingModule({ providers });
    const service = TestBed.inject(LibGamepadService);
    if (start) service.connected();
    const events: LibGamepadButtonEvent[] = [];
    return {
        service,
        events,
        /** Subscribe to every button event (which also starts the service). */
        listen: () => service.buttonEvents().subscribe(e => events.push(e)),
        downs: (action: string) => events.filter(e => e.action === action && e.type === 'down').length,
    };
}

const key = (type: 'keydown' | 'keyup', k: string, init: KeyboardEventInit = {}, target: EventTarget = document.body) =>
    target.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true, ...init }));

beforeEach(() => {
    pads = [];
    hidden = false;
    queued.clear();
    requestFrame.mockClear();
    cancelFrame.mockClear();
    installGamepadApi();
    Object.defineProperty(window, 'requestAnimationFrame', { configurable: true, value: requestFrame });
    Object.defineProperty(window, 'cancelAnimationFrame', { configurable: true, value: cancelFrame });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
});

afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
    restore(navigator, 'getGamepads', originals.getGamepads);
    restore(window, 'requestAnimationFrame', originals.requestAnimationFrame);
    restore(window, 'cancelAnimationFrame', originals.cancelAnimationFrame);
    restore(document, 'hidden', originals.hidden);
});

describe('LibGamepadService — lazy lifecycle', () => {
    it('does nothing when constructed', () => {
        const added = vi.spyOn(document, 'addEventListener');
        setup([], { start: false });
        expect(requestFrame).not.toHaveBeenCalled();
        expect(added).not.toHaveBeenCalled();
        added.mockRestore();
    });

    it('starts on the first registerAction', () => {
        const { service } = setup([], { start: false });
        service.registerAction('confirm', { gamepad: { buttons: [0] } });
        expect(requestFrame).toHaveBeenCalledOnce();
    });

    it('starts on the first subscriber, not on asking for the stream', () => {
        const { service } = setup([], { start: false });
        const stream = service.buttonEvents();
        const analog = service.analog();
        expect(requestFrame).not.toHaveBeenCalled();
        stream.subscribe();
        analog.subscribe();
        expect(requestFrame).toHaveBeenCalledOnce();
    });

    it('starts on the first signal read', () => {
        const { service } = setup([], { start: false });
        expect(service.deviceFamily()).toBe('generic');
        expect(requestFrame).toHaveBeenCalledOnce();
    });

    it('looks once, stops with no pad connected, and restarts on the connect event', () => {
        const { service } = setup([], { start: false });
        service.registerAction('confirm', { gamepad: { buttons: [0] } });
        frame();
        expect(queued.size).toBe(0);
        expect(service.connected()).toBe(false);

        pads = [pad()];
        window.dispatchEvent(new Event('gamepadconnected'));
        expect(service.connected()).toBe(true);
        frame();
        frame();
        expect(queued.size).toBe(1);
    });

    it('stops its loop when the last pad goes', () => {
        pads = [pad()];
        const { service } = setup([], { start: false });
        service.registerAction('confirm', { gamepad: { buttons: [0] } });
        frame();
        expect(queued.size).toBe(1);
        pads = [];
        window.dispatchEvent(new Event('gamepaddisconnected'));
        expect(service.connected()).toBe(false);
        expect(queued.size).toBe(0);
    });

    it('never polls without the Gamepad API (jsdom), and the keyboard still works', () => {
        Reflect.deleteProperty(navigator, 'getGamepads');
        const { service, listen, downs } = setup([], { start: false });
        listen();
        service.registerAction('up', { keyboard: ['w'] });
        expect(requestFrame).not.toHaveBeenCalled();
        key('keydown', 'w');
        expect(downs('up')).toBe(1);
    });

    it('does nothing at all on the server', () => {
        pads = [pad({ pressed: [0] })];
        const { service, listen, events } = setup([{ provide: PLATFORM_ID, useValue: 'server' }], { start: false });
        listen();
        service.registerAction('confirm', { keyboard: ['enter'], gamepad: { buttons: [0] } });
        key('keydown', 'Enter');
        expect(requestFrame).not.toHaveBeenCalled();
        expect(events).toEqual([]);
    });
});

describe('LibGamepadService — pause while hidden', () => {
    it('cancels its frame when the page hides and looks again when it shows', () => {
        pads = [pad()];
        const { service } = setup();
        service.registerAction('confirm', { gamepad: { buttons: [0] } });
        frame();
        expect(queued.size).toBe(1);

        setHidden(true);
        expect(cancelFrame).toHaveBeenCalled();
        expect(queued.size).toBe(0);

        setHidden(false);
        expect(queued.size).toBe(1);
    });

    it('does not start its loop while hidden', () => {
        hidden = true;
        pads = [pad()];
        const { service } = setup();
        service.registerAction('confirm', { gamepad: { buttons: [0] } });
        expect(requestFrame).not.toHaveBeenCalled();
    });
});

describe('LibGamepadService — several pads', () => {
    it('makes the first connected pad active until another is touched', () => {
        pads = [pad({ index: 0 }), pad({ index: 1, id: DUALSENSE })];
        const { service } = setup();
        frame();
        expect(service.activePadIndex()).toBe(0);
        expect(service.deviceFamily()).toBe('xbox');

        pads = [pad({ index: 0 }), pad({ index: 1, id: DUALSENSE, pressed: [LibGamepadButton.A] })];
        frame();
        expect(service.activePadIndex()).toBe(1);
        expect(service.deviceFamily()).toBe('playstation');
    });

    it('switches on a stick pushed past the deadzone, not on drift', () => {
        pads = [pad({ index: 0 }), pad({ index: 1, pressed: [0] })];
        const { service } = setup();
        frame();
        expect(service.activePadIndex()).toBe(1);

        pads = [pad({ index: 0, axes: [0.1, 0.05, 0, 0] }), pad({ index: 1, pressed: [0] })];
        frame();
        expect(service.activePadIndex()).toBe(1);

        pads = [pad({ index: 0, axes: [0.8, 0, 0, 0] }), pad({ index: 1, pressed: [0] })];
        frame();
        expect(service.activePadIndex()).toBe(0);
    });

    it('feeds analog() from the active pad only', () => {
        pads = [pad({ index: 0, axes: [0.5, 0, 0, 0] }), pad({ index: 1, axes: [0, 0, 0, 0] })];
        const { service } = setup();
        frame();
        expect(service.analogState().leftStick.x).toBe(0.5);

        pads = [pad({ index: 0, axes: [0.5, 0, 0, 0] }), pad({ index: 1, axes: [0, -0.9, 0, 0] })];
        frame();
        expect(service.activePadIndex()).toBe(1);
        expect(service.analogState().leftStick).toEqual({ x: 0, y: -0.9 });
    });

    it('takes actions from every pad', () => {
        pads = [pad({ index: 0 }), pad({ index: 1 })];
        const { service, listen, downs } = setup();
        listen();
        service.registerAction('confirm', { gamepad: { buttons: [0] } });
        frame();
        pads = [pad({ index: 0, pressed: [0] }), pad({ index: 1 })];
        frame();
        pads = [pad({ index: 0 }), pad({ index: 1, pressed: [0] })];
        frame();
        expect(downs('confirm')).toBe(2);
    });

    it('stays connected while any pad is, and lets go of what a removed pad held', () => {
        pads = [pad({ index: 0, pressed: [0], axes: [0.7, 0, 0, 0] }), pad({ index: 1, id: DUALSENSE })];
        const { service, listen, events } = setup();
        listen();
        service.registerAction('confirm', { gamepad: { buttons: [0] } });
        frame();
        expect(service.heldActions().has('confirm')).toBe(true);

        pads = [null, pad({ index: 1, id: DUALSENSE })];
        frame();
        expect(events.at(-1)).toMatchObject({ action: 'confirm', type: 'up', button: 0 });
        expect(service.connected()).toBe(true);
        expect(service.activePadIndex()).toBe(1);
        expect(service.deviceFamily()).toBe('playstation');
        expect(service.heldActions().size).toBe(0);
        expect(service.analogState().leftStick.x).toBe(0);

        pads = [];
        window.dispatchEvent(new Event('gamepaddisconnected'));
        expect(service.connected()).toBe(false);
        expect(service.activePadIndex()).toBeNull();
        expect(service.deviceFamily()).toBe('generic');
    });

    it('treats a different pad in the same slot as a new pad', () => {
        pads = [pad({ index: 0, pressed: [0] })];
        const { service, listen, events } = setup();
        listen();
        service.registerAction('confirm', { gamepad: { buttons: [0] } });
        frame();
        pads = [pad({ index: 0, id: DUALSENSE, pressed: [0] })];
        frame();
        expect(events.map(e => e.type)).toEqual(['down', 'up', 'down']);
    });

    it('settles the sticks to neutral when the last pad goes mid-push', () => {
        pads = [pad({ axes: [0.9, 0, 0, 0] })];
        const { service } = setup();
        const seen: LibAnalogState[] = [];
        service.analog().subscribe(a => seen.push(a));
        frame();
        pads = [];
        window.dispatchEvent(new Event('gamepaddisconnected'));
        expect(seen.map(a => a.leftStick.x)).toEqual([0.9, 0]);
    });
});

describe('libGamepadDeviceFamily', () => {
    const cases: [string, string][] = [
        // Chromium
        [DUALSENSE, 'playstation'],
        ['Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)', 'playstation'],
        [XBOX, 'xbox'],
        ['Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', 'xbox'],
        ['Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', 'nintendo'],
        ['HORI Pad for Nintendo Switch (Vendor: 0f0d Product: 00c1)', 'nintendo'],
        ['8BitDo SN30 Pro (Vendor: 2dc8 Product: 6101)', 'generic'],
        ['USB Gamepad (STANDARD GAMEPAD Vendor: 0079 Product: 0011)', 'generic'],
        // Firefox: hex vendor-product prefix, leading zeros dropped
        ['54c-ce6-DualSense Wireless Controller', 'playstation'],
        ['45e-28e-Controller', 'xbox'],
        ['57e-2006-Joy-Con (L)', 'nintendo'],
        ['79-11-USB Gamepad', 'generic'],
        // Safari: the name alone
        ['DualShock 4 Wireless Controller', 'playstation'],
        ['Joy-Con (L/R)', 'nintendo'],
        ['Xbox Wireless Controller', 'xbox'],
        ['Generic USB Joystick', 'generic'],
        ['', 'generic'],
    ];

    it.each(cases)('reads %j as %s', (id, family) => {
        expect(libGamepadDeviceFamily(id)).toBe(family);
    });

    it('lets the vendor beat the name', () => {
        expect(libGamepadDeviceFamily('Xbox-style pad (Vendor: 054c Product: 0001)')).toBe('playstation');
    });
});

describe('LibGamepadService — signals mirror the streams', () => {
    it('analogState is the latest analog() emission', () => {
        pads = [pad()];
        const { service } = setup();
        const seen: LibAnalogState[] = [];
        service.analog().subscribe(a => seen.push(a));
        expect(service.analogState()).toEqual({
            leftStick: { x: 0, y: 0 },
            rightStick: { x: 0, y: 0 },
            triggers: { left: 0, right: 0 },
        });
        for (const axes of [[0.5, 0, 0, 0], [0.5, 0.3, -0.6, 0], [0, 0, 0, 0]]) {
            pads = [pad({ axes, values: { 7: 0.8 } })];
            frame();
            expect(service.analogState()).toEqual(seen.at(-1));
        }
        service.setVirtualStick(0.4, -0.4);
        expect(service.analogState()).toEqual(seen.at(-1));
        expect(service.analogState().leftStick).toEqual({ x: 0.4, y: -0.4 });
    });

    it('heldActions follows the down/up events of every source', () => {
        pads = [pad()];
        const { service } = setup();
        service.registerAction('up', { keyboard: ['W'], gamepad: { buttons: [12] } });
        service.registerAction('confirm', { gamepad: { buttons: [0] } });
        frame();
        expect([...service.heldActions()]).toEqual([]);

        key('keydown', 'w');
        expect([...service.heldActions()]).toEqual(['up']);
        pads = [pad({ pressed: [0] })];
        frame();
        expect([...service.heldActions()].sort()).toEqual(['confirm', 'up']);
        key('keyup', 'w');
        expect([...service.heldActions()]).toEqual(['confirm']);
        pads = [pad()];
        frame();
        expect(service.heldActions().size).toBe(0);

        service.setVirtualButton(12, true);
        expect([...service.heldActions()]).toEqual(['up']);
        service.setVirtualButton(12, false);
        expect(service.heldActions().size).toBe(0);
    });

    it('heldInputs lists every held input by source, registered or not, intercepted included', () => {
        pads = [pad()];
        const { service } = setup();
        frame();
        const held = () => {
            const { keys, buttons, sticks } = service.heldInputs();
            return { keys: [...keys], buttons: [...buttons], sticks: [...sticks] };
        };
        expect(held()).toEqual({ keys: [], buttons: [], sticks: [] });

        const stop = service.interceptPresses(() => true, { graceMs: 0 });
        key('keydown', 'Q');
        pads = [pad({ pressed: [LibGamepadButton.DPAD_UP], axes: [0.9, 0, 0, 0] })];
        frame();
        expect(held()).toEqual({ keys: ['q'], buttons: [LibGamepadButton.DPAD_UP], sticks: ['left-right'] });

        key('keyup', 'Q');
        pads = [pad()];
        frame();
        expect(held()).toEqual({ keys: [], buttons: [], sticks: [] });
        stop();

        service.setVirtualButton(LibGamepadButton.B, true);
        expect(held().buttons).toEqual([LibGamepadButton.B]);
        service.setVirtualButton(LibGamepadButton.B, false);
        expect(held().buttons).toEqual([]);
    });

    it('heldActions keeps its identity when nothing changed', () => {
        pads = [pad({ pressed: [0] })];
        const { service } = setup();
        service.registerAction('confirm', { gamepad: { buttons: [0] } });
        frame();
        const before = service.heldActions();
        frame();
        expect(service.heldActions()).toBe(before);
    });

    it('bindings is the registered map, keys lower-cased', () => {
        const { service } = setup();
        service.registerAction('up', { keyboard: ['ArrowUp', 'W'], gamepad: { buttons: [12] } });
        service.registerAction('back', { keyboard: ['Escape'] });
        expect(Object.fromEntries(service.bindings())).toEqual({
            up: { keyboard: ['arrowup', 'w'], gamepad: { buttons: [12] } },
            back: { keyboard: ['escape'], gamepad: undefined },
        });
        service.unregisterAction('back');
        expect([...service.bindings().keys()]).toEqual(['up']);
        service.clearActions();
        expect(service.bindings().size).toBe(0);
    });
});

describe('LibGamepadService — the v1 API, as before', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
    });

    it('emits keyboard down/up for a registered action, matching keys case-insensitively', () => {
        const { service, listen, events } = setup();
        listen();
        service.registerAction('up', { keyboard: ['ArrowUp', 'w'] });
        key('keydown', 'W');
        key('keyup', 'W');
        key('keydown', 'ArrowUp');
        expect(events).toEqual([
            { action: 'up', type: 'down', button: -1, device: LibGamepadInputDevice.KEYBOARD, timestamp: Date.now() },
            { action: 'up', type: 'up', button: -1, device: LibGamepadInputDevice.KEYBOARD, timestamp: Date.now() },
            { action: 'up', type: 'down', button: -1, device: LibGamepadInputDevice.KEYBOARD, timestamp: Date.now() },
        ]);
    });

    it('auto-repeats a held key every 250 ms until it is let go, ignoring the OS key repeat', () => {
        const { service, listen, downs } = setup();
        listen();
        service.registerAction('up', { keyboard: ['w'] });
        key('keydown', 'w');
        key('keydown', 'w', { repeat: true });
        vi.advanceTimersByTime(249);
        expect(downs('up')).toBe(1);
        vi.advanceTimersByTime(1);
        expect(downs('up')).toBe(2);
        vi.advanceTimersByTime(250);
        expect(downs('up')).toBe(3);
        key('keyup', 'w');
        vi.advanceTimersByTime(1000);
        expect(downs('up')).toBe(3);
    });

    it('auto-repeats a held pad button the same way, tagged GAMEPAD with its index', () => {
        pads = [pad()];
        const { service, listen, events, downs } = setup();
        listen();
        service.registerAction('confirm', { gamepad: { buttons: [0] } });
        frame();
        pads = [pad({ pressed: [0] })];
        frame();
        vi.advanceTimersByTime(500);
        expect(downs('confirm')).toBe(3);
        expect(events[0]).toMatchObject({ button: 0, device: LibGamepadInputDevice.GAMEPAD });
        pads = [pad()];
        frame();
        vi.advanceTimersByTime(1000);
        expect(downs('confirm')).toBe(3);
        expect(events.at(-1)).toMatchObject({ type: 'up', button: 0 });
    });

    it('lets go of a held button the pad stops reporting, once, and stops its repeat', () => {
        pads = [pad({ pressed: [LibGamepadButton.DPAD_UP] })];
        const { service, listen, events, downs } = setup();
        listen();
        service.registerAction('up', { gamepad: { buttons: [LibGamepadButton.DPAD_UP] } });
        frame();
        vi.advanceTimersByTime(500);
        expect(downs('up')).toBe(3);

        // Same id, same slot, fewer buttons.
        pads = [pad({ count: 4 })];
        frame();
        frame();
        vi.advanceTimersByTime(1000);
        expect(downs('up')).toBe(3);
        expect(events.filter(e => e.type === 'up')).toEqual([
            expect.objectContaining({ action: 'up', button: LibGamepadButton.DPAD_UP }),
        ]);
        expect(service.heldActions().size).toBe(0);
        expect(service.heldInputs().buttons.size).toBe(0);
    });

    it('presses a button the pad starts reporting, and leaves the ones it already held alone', () => {
        pads = [pad({ count: 4, pressed: [0] })];
        const { service, listen, events } = setup();
        listen();
        service.registerAction('confirm', { gamepad: { buttons: [0] } });
        service.registerAction('up', { gamepad: { buttons: [LibGamepadButton.DPAD_UP] } });
        frame();
        pads = [pad({ pressed: [0] })];
        frame();
        expect(events.map(e => [e.action, e.type])).toEqual([['confirm', 'down']]);
        pads = [pad({ pressed: [0, LibGamepadButton.DPAD_UP] })];
        frame();
        pads = [pad()];
        frame();
        expect(events.map(e => [e.action, e.type])).toEqual([
            ['confirm', 'down'],
            ['up', 'down'],
            ['confirm', 'up'],
            ['up', 'up'],
        ]);
    });

    it('counts a button already down on the first frame as a press', () => {
        pads = [pad({ pressed: [LibGamepadButton.SELECT] })];
        const { service, listen, downs } = setup();
        listen();
        service.registerAction('report', { gamepad: { buttons: [LibGamepadButton.SELECT] } });
        frame();
        expect(downs('report')).toBe(1);
    });

    it('reads one frame when its poll is called directly, as pmd-online specs do', () => {
        const { service, listen, downs } = setup();
        listen();
        service.registerAction('page', { gamepad: { buttons: [LibGamepadButton.LT] } });
        const poll = () => (service as unknown as { poll(): void }).poll();
        pads = [pad()];
        poll();
        pads = [pad({ pressed: [LibGamepadButton.LT], values: { [LibGamepadButton.LT]: 0.4 } })];
        poll();
        expect(downs('page')).toBe(1);
        // Called by hand or by the loop, there is only ever one frame pending.
        expect(queued.size).toBe(1);
    });

    it('ignores keys typed into a text field', () => {
        const { service, listen, events } = setup();
        listen();
        service.registerAction('up', { keyboard: ['w'] });
        const input = document.createElement('input');
        document.body.append(input);
        key('keydown', 'w', {}, input);
        input.remove();
        expect(events).toEqual([]);
    });

    it('onAction emits only the downs of its action', () => {
        const { service } = setup();
        const seen: LibGamepadButtonEvent[] = [];
        service.onAction('up').subscribe(e => seen.push(e));
        service.registerAction('up', { keyboard: ['w'] });
        service.registerAction('down', { keyboard: ['s'] });
        key('keydown', 'w');
        key('keyup', 'w');
        key('keydown', 's');
        expect(seen.map(e => [e.action, e.type])).toEqual([['up', 'down']]);
    });

    it('setVirtualButton presses like a pad, once per press', () => {
        const { service, listen, events } = setup();
        listen();
        service.registerAction('confirm', { gamepad: { buttons: [0] } });
        service.setVirtualButton(0, true);
        service.setVirtualButton(0, true);
        expect(service.lastDevice()).toBe(LibGamepadInputDevice.GAMEPAD);
        service.setVirtualButton(0, false);
        service.setVirtualButton(0, false);
        expect(events.map(e => [e.type, e.button, e.device])).toEqual([
            ['down', 0, LibGamepadInputDevice.GAMEPAD],
            ['up', 0, LibGamepadInputDevice.GAMEPAD],
        ]);
    });

    it('setVirtualStick emits through analog(), deadzoned, only on change', () => {
        const { service } = setup();
        const seen: LibAnalogState[] = [];
        service.analog().subscribe(a => seen.push(a));
        service.setVirtualStick(0.1, -0.5);
        service.setVirtualStick(0.12, -0.5);
        service.setVirtualStick(0.6, -0.5);
        expect(seen.map(a => a.leftStick)).toEqual([
            { x: 0, y: -0.5 },
            { x: 0.6, y: -0.5 },
        ]);
    });

    it('reads sticks and triggers from the pad, deadzoned, only on change', () => {
        pads = [pad({ axes: [0.1, -0.5, 0.2, 0.9], values: { 6: 0.1, 7: 0.5 } })];
        const { service } = setup();
        const seen: LibAnalogState[] = [];
        service.analog().subscribe(a => seen.push(a));
        frame();
        frame();
        expect(seen).toEqual([
            { leftStick: { x: 0, y: -0.5 }, rightStick: { x: 0.2, y: 0.9 }, triggers: { left: 0, right: 0.5 } },
        ]);
    });

    it('unregisterAction and clearActions stop a running repeat', () => {
        const { service, listen, downs } = setup();
        listen();
        service.registerAction('up', { keyboard: ['w'] });
        service.registerAction('down', { keyboard: ['s'] });
        key('keydown', 'w');
        service.unregisterAction('up');
        key('keydown', 's');
        service.clearActions();
        vi.advanceTimersByTime(1000);
        expect(downs('up')).toBe(1);
        expect(downs('down')).toBe(1);
    });

    it('lastDevice follows the latest press', () => {
        pads = [pad()];
        const { service } = setup();
        expect(service.lastDevice()).toBe(LibGamepadInputDevice.KEYBOARD);
        frame();
        pads = [pad({ pressed: [3] })];
        frame();
        expect(service.lastDevice()).toBe(LibGamepadInputDevice.GAMEPAD);
        key('keydown', 'x');
        expect(service.lastDevice()).toBe(LibGamepadInputDevice.KEYBOARD);
    });

    it('keeps the standard button indices', () => {
        expect(LibGamepadButton).toEqual({
            A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, SELECT: 8, START: 9,
            L3: 10, R3: 11, DPAD_UP: 12, DPAD_DOWN: 13, DPAD_LEFT: 14, DPAD_RIGHT: 15, META: 16,
        });
    });
});

describe('LibGamepadService — keys that never stick (pmd-online HeldKeys rules)', () => {
    it('releases a key on its physical code when Shift changed its key in between', () => {
        const { service, listen, events } = setup();
        listen();
        service.registerAction('one', { keyboard: ['1'] });
        key('keydown', '1', { code: 'Digit1' });
        key('keyup', '!', { code: 'Digit1' });
        expect(events.map(e => e.type)).toEqual(['down', 'up']);
    });

    it('honours a keyup that lands in a text field', () => {
        const { service, listen, events } = setup();
        listen();
        service.registerAction('up', { keyboard: ['w'] });
        key('keydown', 'w');
        const input = document.createElement('input');
        document.body.append(input);
        key('keyup', 'w', {}, input);
        input.remove();
        expect(events.map(e => e.type)).toEqual(['down', 'up']);
    });

    it('lets go of every key when the window loses focus', () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
        const { service, listen, downs, events } = setup();
        listen();
        service.registerAction('up', { keyboard: ['w'] });
        key('keydown', 'w');
        window.dispatchEvent(new Event('blur'));
        vi.advanceTimersByTime(1000);
        expect(downs('up')).toBe(1);
        expect(events.at(-1)?.type).toBe('up');
        expect(service.heldActions().size).toBe(0);
    });
});

describe('provideLibGamepad', () => {
    it('defaults to v1', () => {
        expect(DEFAULT_LIB_GAMEPAD_CONFIG).toEqual({
            deadzone: 0.15,
            deadzoneShape: 'axial',
            stickPress: 0.6,
            stickRelease: 0.4,
            repeatDelayMs: 250,
            repeatIntervalMs: 250,
            confirmGraceMs: 0,
            confirmRequiresFreshPress: false,
        });
    });

    it('tunes the deadzone and the repeat', () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
        const { service, listen, downs } = setup([
            provideLibGamepad({ deadzone: 0.3, repeatDelayMs: 400, repeatIntervalMs: 100 }),
        ]);
        listen();
        service.registerAction('up', { keyboard: ['w'] });
        key('keydown', 'w');
        vi.advanceTimersByTime(399);
        expect(downs('up')).toBe(1);
        vi.advanceTimersByTime(1);
        expect(downs('up')).toBe(2);
        vi.advanceTimersByTime(200);
        expect(downs('up')).toBe(4);

        service.setVirtualStick(0.25, 0.35);
        expect(service.analogState().leftStick).toEqual({ x: 0, y: 0.35 });
    });
});

const useFakeTimers = () =>
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });

/** Each event as `[action, type]`, for reading a sequence at a glance. */
const seq = (events: LibGamepadButtonEvent[]) => events.map(e => [e.action, e.type]);

describe('LibGamepadService — repeat curves', () => {
    beforeEach(() => {
        useFakeTimers();
    });

    it('gives an action its own delay, then its own interval', () => {
        const { service, listen, downs } = setup();
        listen();
        service.registerAction('up', { keyboard: ['w'], repeat: { delayMs: 500, intervalMs: 100 } });
        service.registerAction('down', { keyboard: ['s'] });
        key('keydown', 'w');
        key('keydown', 's');
        vi.advanceTimersByTime(499);
        expect(downs('up')).toBe(1);
        expect(downs('down')).toBe(2);
        vi.advanceTimersByTime(1);
        expect(downs('up')).toBe(2);
        vi.advanceTimersByTime(100);
        expect(downs('up')).toBe(3);
        vi.advanceTimersByTime(300);
        expect(downs('up')).toBe(6);
        expect(downs('down')).toBe(4);
        key('keyup', 'w');
        vi.advanceTimersByTime(1000);
        expect(downs('up')).toBe(6);
    });

    it('lets an action’s curve beat the global one', () => {
        const { service, listen, downs } = setup([provideLibGamepad({ repeatDelayMs: 400, repeatIntervalMs: 400 })]);
        listen();
        service.registerAction('up', { keyboard: ['w'], repeat: { delayMs: 100, intervalMs: 50 } });
        key('keydown', 'w');
        vi.advanceTimersByTime(100);
        expect(downs('up')).toBe(2);
        vi.advanceTimersByTime(100);
        expect(downs('up')).toBe(4);
    });

    it('repeat: false is one down per press, however long it is held', () => {
        pads = [pad()];
        const { service, listen, events } = setup();
        listen();
        service.registerAction('confirm', { keyboard: ['enter'], gamepad: { buttons: [0] }, repeat: false });
        key('keydown', 'Enter');
        vi.advanceTimersByTime(2000);
        key('keyup', 'Enter');
        frame();
        pads = [pad({ pressed: [0] })];
        frame();
        vi.advanceTimersByTime(2000);
        pads = [pad()];
        frame();
        expect(seq(events)).toEqual([
            ['confirm', 'down'],
            ['confirm', 'up'],
            ['confirm', 'down'],
            ['confirm', 'up'],
        ]);
    });

    it('repeats a held pad button on its action’s curve', () => {
        pads = [pad()];
        const { service, listen, downs } = setup();
        listen();
        service.registerAction('page', { gamepad: { buttons: [LibGamepadButton.RB] }, repeat: { delayMs: 450, intervalMs: 220 } });
        frame();
        pads = [pad({ pressed: [LibGamepadButton.RB] })];
        frame();
        vi.advanceTimersByTime(449);
        expect(downs('page')).toBe(1);
        vi.advanceTimersByTime(1);
        expect(downs('page')).toBe(2);
        vi.advanceTimersByTime(440);
        expect(downs('page')).toBe(4);
    });

    it('stores the repeat in bindings', () => {
        const { service } = setup();
        service.registerAction('confirm', { gamepad: { buttons: [0] }, repeat: false });
        expect(service.bindings().get('confirm')?.repeat).toBe(false);
    });
});

describe('LibGamepadService — radial deadzone', () => {
    const radial = () => setup([provideLibGamepad({ deadzoneShape: 'radial' })]);
    const left = (service: LibGamepadService, x: number, y: number) => {
        pads = [pad({ axes: [x, y, 0, 0] })];
        frame();
        return service.analogState().leftStick;
    };

    it('zeroes everything inside the circle, diagonals included', () => {
        const { service } = radial();
        expect(left(service, 0.1, -0.1)).toEqual({ x: 0, y: 0 });
        expect(left(service, 0, 0.149)).toEqual({ x: 0, y: 0 });
    });

    it('reads exactly 0 at the circle’s edge and ramps from there, not from the deadzone', () => {
        const { service } = radial();
        expect(left(service, 0.15, 0)).toEqual({ x: 0, y: 0 });
        expect(left(service, 0, -0.15)).toEqual({ x: 0, y: 0 });
        const justPast = left(service, 0.16, 0);
        expect(justPast.x).toBeCloseTo(0.01 / 0.85, 10);
        expect(justPast.y).toBe(0);
        expect(left(service, 0.575, 0).x).toBeCloseTo(0.5, 10);
    });

    it('reaches 1 at full tilt and caps a corner past the unit circle', () => {
        const { service } = radial();
        expect(left(service, 1, 0)).toEqual({ x: 1, y: 0 });
        expect(left(service, 0, -1)).toEqual({ x: 0, y: -1 });
        const corner = left(service, 1, 1);
        expect(corner.x).toBeCloseTo(Math.SQRT1_2, 10);
        expect(corner.y).toBeCloseTo(Math.SQRT1_2, 10);
    });

    it('keeps the direction, and a small diagonal the axial cut would drop', () => {
        const { service } = radial();
        const ramped = (0.5 - 0.15) / 0.85;
        const pushed = left(service, 0.3, -0.4);
        expect(pushed.x).toBeCloseTo(0.6 * ramped, 10);
        expect(pushed.y).toBeCloseTo(-0.8 * ramped, 10);
        const diagonal = left(service, 0.12, 0.12);
        expect(diagonal.x).toBeGreaterThan(0);
        expect(diagonal.x).toBeCloseTo(diagonal.y, 10);
    });

    it('applies to the right stick and the on-screen stick, not the triggers', () => {
        const { service } = radial();
        pads = [pad({ axes: [0, 0, 0.1, 0.1], values: { 6: 0.1, 7: 0.5 } })];
        frame();
        expect(service.analogState().rightStick).toEqual({ x: 0, y: 0 });
        expect(service.analogState().triggers).toEqual({ left: 0, right: 0.5 });
        pads = [];
        window.dispatchEvent(new Event('gamepaddisconnected'));
        service.setVirtualStick(0, 1);
        expect(service.analogState().leftStick).toEqual({ x: 0, y: 1 });
        service.setVirtualStick(0.1, 0.1);
        expect(service.analogState().leftStick).toEqual({ x: 0, y: 0 });
    });

    it('honours a tuned deadzone', () => {
        const { service } = setup([provideLibGamepad({ deadzoneShape: 'radial', deadzone: 0.25 })]);
        expect(left(service, 0.2, 0.1)).toEqual({ x: 0, y: 0 });
        expect(left(service, 0.625, 0).x).toBeCloseTo(0.5, 10);
    });
});

describe('LibGamepadService — stick as d-pad', () => {
    beforeEach(() => {
        useFakeTimers();
    });

    function walker(providers: Provider[] = [], repeat?: false) {
        pads = [pad()];
        const harness = setup(providers);
        harness.listen();
        const { service } = harness;
        service.registerAction('up', { keyboard: ['arrowup'], gamepad: { buttons: [12], stick: ['left-up'] }, repeat });
        service.registerAction('down', { gamepad: { buttons: [13], stick: ['left-down'] }, repeat });
        service.registerAction('left', { gamepad: { stick: ['left-left'] }, repeat });
        service.registerAction('right', { gamepad: { stick: ['left-right'] }, repeat });
        frame();
        const stick = (x: number, y: number, rx = 0, ry = 0) => {
            pads = [pad({ axes: [x, y, rx, ry] })];
            frame();
        };
        return { ...harness, stick };
    }

    it('presses an action when the stick is pushed its way, tagged with the direction', () => {
        const { stick, events, service } = walker();
        stick(0, -0.59);
        expect(events).toEqual([]);
        stick(0, -0.6);
        expect(events).toEqual([
            { action: 'up', type: 'down', button: -1, device: LibGamepadInputDevice.GAMEPAD, timestamp: Date.now(), stick: 'left-up' },
        ]);
        expect(service.lastDevice()).toBe(LibGamepadInputDevice.GAMEPAD);
        expect([...service.heldActions()]).toEqual(['up']);
        stick(0, 0);
        expect(events.at(-1)).toMatchObject({ action: 'up', type: 'up', stick: 'left-up' });
        expect(service.heldActions().size).toBe(0);
    });

    it('does not chatter at the threshold: in at stickPress, out below stickRelease', () => {
        const { stick, events } = walker();
        for (const y of [0.55, 0.6, 0.58, 0.45, 0.62, 0.41, 0.6, 0.4]) stick(0, y);
        expect(seq(events)).toEqual([['down', 'down']]);
        stick(0, 0.39);
        expect(seq(events)).toEqual([['down', 'down'], ['down', 'up']]);
        for (const y of [0.45, 0.59, 0.5]) stick(0, y);
        expect(events).toHaveLength(2);
        stick(0, 0.6);
        expect(seq(events)).toEqual([['down', 'down'], ['down', 'up'], ['down', 'down']]);
    });

    it('takes the dominant axis, and keeps a held direction across the diagonal', () => {
        const { stick, events } = walker();
        stick(0.7, 0.69);
        stick(0.69, 0.7);
        stick(0.7, 0.69);
        expect(seq(events)).toEqual([['right', 'down']]);
        // Rolled round to up: right holds until it falls below release.
        stick(0.5, -0.8);
        expect(seq(events)).toEqual([['right', 'down']]);
        stick(0.3, -0.9);
        expect(seq(events)).toEqual([
            ['right', 'down'],
            ['right', 'up'],
            ['up', 'down'],
        ]);
    });

    it('tunes the thresholds', () => {
        const { stick, events } = walker([provideLibGamepad({ stickPress: 0.8, stickRelease: 0.2 })]);
        stick(-0.79, 0);
        expect(events).toEqual([]);
        stick(-0.8, 0);
        stick(-0.21, 0);
        expect(seq(events)).toEqual([['left', 'down']]);
        stick(-0.19, 0);
        expect(seq(events)).toEqual([['left', 'down'], ['left', 'up']]);
    });

    it('repeats a held direction like a held button', () => {
        const { stick, downs } = walker();
        stick(0, 0.9);
        vi.advanceTimersByTime(749);
        expect(downs('down')).toBe(3);
        vi.advanceTimersByTime(1);
        expect(downs('down')).toBe(4);
        stick(0, 0);
        vi.advanceTimersByTime(1000);
        expect(downs('down')).toBe(4);
    });

    it('steps once per deflection with repeat: false (pmd-online’s menu stick)', () => {
        const { stick, downs } = walker([], false);
        stick(0, 0.9);
        vi.advanceTimersByTime(2000);
        stick(0, 0);
        stick(0, 0.9);
        expect(downs('down')).toBe(2);
    });

    it('reads the right stick only for right-* directions', () => {
        const { stick, events, service } = walker();
        service.registerAction('camera', { gamepad: { stick: ['right-left'] } });
        stick(0, 0, -0.9, 0);
        expect(seq(events)).toEqual([['camera', 'down']]);
        stick(-0.9, 0, -0.9, 0);
        expect(seq(events)).toEqual([['camera', 'down'], ['left', 'down']]);
    });

    it('ignores directions no action binds', () => {
        pads = [pad()];
        const { service, listen, events } = setup();
        listen();
        service.registerAction('confirm', { gamepad: { buttons: [0] } });
        frame();
        pads = [pad({ axes: [0.9, 0, 0, 0] })];
        frame();
        expect(events).toEqual([]);
    });

    it('lets go of a held direction when its pad goes', () => {
        const { stick, events, service } = walker();
        stick(0, -0.9);
        pads = [];
        window.dispatchEvent(new Event('gamepaddisconnected'));
        expect(seq(events)).toEqual([['up', 'down'], ['up', 'up']]);
        expect(service.heldActions().size).toBe(0);
    });

    it('walks with the on-screen stick too', () => {
        const { service, listen, events } = setup();
        listen();
        service.registerAction('up', { gamepad: { stick: ['left-up'] } });
        service.setVirtualStick(0, -0.7);
        service.setVirtualStick(0, -0.5);
        service.setVirtualStick(0, -0.3);
        expect(seq(events)).toEqual([['up', 'down'], ['up', 'up']]);
    });
});

describe('LibGamepadService — confirm grace', () => {
    beforeEach(() => {
        useFakeTimers();
    });

    it('holds a button already down when armed, repeats and release included, until it is let go', () => {
        pads = [pad()];
        const { service, listen, events } = setup();
        listen();
        service.registerAction('confirm', { gamepad: { buttons: [0] } });
        frame();
        pads = [pad({ pressed: [0] })];
        frame();
        expect(seq(events)).toEqual([['confirm', 'down']]);

        // The A that closed one screen is still down as the next one opens.
        service.armConfirmGrace();
        vi.advanceTimersByTime(1000);
        frame();
        pads = [pad()];
        frame();
        expect(seq(events)).toEqual([['confirm', 'down']]);

        pads = [pad({ pressed: [0] })];
        frame();
        pads = [pad()];
        frame();
        expect(seq(events)).toEqual([['confirm', 'down'], ['confirm', 'down'], ['confirm', 'up']]);
    });

    it('holds a key already down the same way, and lets a fresh key through', () => {
        const { service, listen, events } = setup();
        listen();
        service.registerAction('confirm', { keyboard: ['enter', ' '] });
        key('keydown', 'Enter');
        service.armConfirmGrace(['confirm']);
        vi.advanceTimersByTime(1000);
        key('keydown', ' ');
        key('keyup', ' ');
        key('keyup', 'Enter');
        key('keydown', 'Enter');
        expect(seq(events)).toEqual([
            ['confirm', 'down'],
            ['confirm', 'down'],
            ['confirm', 'up'],
            ['confirm', 'down'],
        ]);
    });

    it('holds a stick direction already pushed', () => {
        pads = [pad()];
        const { service, listen, events } = setup();
        listen();
        service.registerAction('down', { gamepad: { stick: ['left-down'] } });
        pads = [pad({ axes: [0, 0.9, 0, 0] })];
        frame();
        service.armConfirmGrace();
        vi.advanceTimersByTime(1000);
        pads = [pad()];
        frame();
        pads = [pad({ axes: [0, 0.9, 0, 0] })];
        frame();
        expect(seq(events)).toEqual([['down', 'down'], ['down', 'down']]);
    });

    it('arms only the actions it is given', () => {
        const { service, listen, downs } = setup();
        listen();
        service.registerAction('confirm', { keyboard: ['enter'] });
        service.registerAction('attack', { keyboard: ['enter'] });
        key('keydown', 'Enter');
        service.armConfirmGrace(['confirm']);
        vi.advanceTimersByTime(250);
        expect(downs('confirm')).toBe(1);
        expect(downs('attack')).toBe(2);
    });

    it('with confirmRequiresFreshPress, (re)registering arms the action', () => {
        pads = [pad({ pressed: [0] })];
        const { service, listen, events } = setup([provideLibGamepad({ confirmRequiresFreshPress: true })]);
        listen();
        service.registerAction('close', { gamepad: { buttons: [0] } });
        frame();
        expect(seq(events)).toEqual([['close', 'down']]);
        // The next screen takes over the same action while A is still down.
        service.registerAction('close', { gamepad: { buttons: [0] } });
        service.registerAction('open', { gamepad: { buttons: [0] } });
        vi.advanceTimersByTime(1000);
        pads = [pad()];
        frame();
        expect(seq(events)).toEqual([['close', 'down']]);
        pads = [pad({ pressed: [0] })];
        frame();
        expect(seq(events)).toEqual([['close', 'down'], ['close', 'down'], ['open', 'down']]);
    });

    it('without it, registering leaves a held input alone (v1)', () => {
        const { service, listen, events } = setup();
        listen();
        key('keydown', 'Enter');
        service.registerAction('confirm', { keyboard: ['enter'] });
        key('keyup', 'Enter');
        expect(seq(events)).toEqual([['confirm', 'up']]);
    });

    it('ignores a fresh press for confirmGraceMs after arming, until that press is let go', () => {
        const { service, listen, events } = setup([provideLibGamepad({ confirmGraceMs: 250 })]);
        listen();
        service.registerAction('confirm', { keyboard: ['enter'] });
        vi.advanceTimersByTime(1000);
        service.armConfirmGrace();
        vi.advanceTimersByTime(249);
        key('keydown', 'Enter');
        // Held past the window: still the mash it was, repeats and all.
        vi.advanceTimersByTime(1000);
        key('keyup', 'Enter');
        expect(events).toEqual([]);
        key('keydown', 'Enter');
        expect(seq(events)).toEqual([['confirm', 'down']]);
    });

    it('lets the first press at the window’s end through', () => {
        pads = [pad()];
        const { service, listen, downs } = setup([provideLibGamepad({ confirmGraceMs: 250 })]);
        listen();
        service.registerAction('confirm', { gamepad: { buttons: [0] } });
        frame();
        vi.advanceTimersByTime(250);
        pads = [pad({ pressed: [0] })];
        frame();
        expect(downs('confirm')).toBe(1);
    });

    it('opens the window on registration when confirmGraceMs is set', () => {
        const { service, listen, downs } = setup([provideLibGamepad({ confirmGraceMs: 250 })]);
        listen();
        service.registerAction('confirm', { keyboard: ['enter'] });
        key('keydown', 'Enter');
        key('keyup', 'Enter');
        vi.advanceTimersByTime(250);
        key('keydown', 'Enter');
        expect(downs('confirm')).toBe(1);
    });

    it('takes a window per call, and none by default', () => {
        const { service, listen, downs } = setup();
        listen();
        service.registerAction('confirm', { keyboard: ['enter'] });
        service.armConfirmGrace();
        key('keydown', 'Enter');
        key('keyup', 'Enter');
        expect(downs('confirm')).toBe(1);

        service.armConfirmGrace(undefined, { graceMs: 400 });
        vi.advanceTimersByTime(399);
        key('keydown', 'Enter');
        key('keyup', 'Enter');
        vi.advanceTimersByTime(1);
        key('keydown', 'Enter');
        expect(downs('confirm')).toBe(2);
    });

    it('is forgotten with the action', () => {
        const { service, listen, downs } = setup();
        listen();
        service.registerAction('confirm', { keyboard: ['enter'] });
        key('keydown', 'Enter');
        service.armConfirmGrace(undefined, { graceMs: 1000 });
        service.unregisterAction('confirm');
        key('keyup', 'Enter');
        service.registerAction('confirm', { keyboard: ['enter'] });
        key('keydown', 'Enter');
        expect(downs('confirm')).toBe(2);
    });
});

describe('LibGamepadService — interceptPresses', () => {
    it('hands a fresh press to the interceptor instead of the actions, release included', () => {
        const { service, listen, events } = setup();
        listen();
        service.registerAction('confirm', { keyboard: ['enter'], gamepad: { buttons: [LibGamepadButton.A] } });
        const seen: unknown[] = [];
        const stop = service.interceptPresses(input => (seen.push(input), true));
        const down = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
        document.body.dispatchEvent(down);
        stop();
        // Let go after the interceptor is gone: still nothing.
        const up = new KeyboardEvent('keyup', { key: 'Enter', bubbles: true, cancelable: true });
        document.body.dispatchEvent(up);
        expect(seen).toEqual([{ kind: 'key', key: 'enter' }]);
        expect(down.defaultPrevented).toBe(true);
        expect(up.defaultPrevented).toBe(true);
        expect(events).toEqual([]);

        key('keydown', 'Enter');
        expect(events.map(e => e.type)).toEqual(['down']);
    });

    it('lets a press it declines through to the actions', () => {
        const { service, listen, downs } = setup();
        listen();
        service.registerAction('confirm', { keyboard: ['enter'] });
        service.interceptPresses(() => false);
        const down = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
        document.body.dispatchEvent(down);
        expect(downs('confirm')).toBe(1);
        expect(down.defaultPrevented).toBe(false);
    });

    it('sees buttons and stick directions, not inputs already held', () => {
        const { service } = setup();
        pads = [pad({ pressed: [LibGamepadButton.A] })];
        frame();
        const seen: unknown[] = [];
        service.interceptPresses(input => (seen.push(input), true));
        pads = [pad({ pressed: [LibGamepadButton.A, LibGamepadButton.B], axes: [0, 0, -0.9, 0] })];
        frame();
        expect(seen).toEqual([
            { kind: 'button', button: LibGamepadButton.B },
            { kind: 'stick', stick: 'right-left' },
        ]);
    });

    it('swallows a press within graceMs without showing it to the interceptor', () => {
        useFakeTimers();
        const { service, listen, events } = setup();
        listen();
        service.registerAction('confirm', { keyboard: ['enter'] });
        const seen: unknown[] = [];
        service.interceptPresses(input => (seen.push(input), true), { graceMs: 200 });
        key('keydown', 'Enter');
        vi.advanceTimersByTime(200);
        key('keyup', 'Enter');
        key('keydown', 'x');
        expect(seen).toEqual([{ kind: 'key', key: 'x' }]);
        expect(events).toEqual([]);
    });

    it('stops running repeats, including one whose subscriber opened it', () => {
        useFakeTimers();
        const { service } = setup();
        service.registerAction('up', { keyboard: ['arrowup'] });
        service.registerAction('down', { keyboard: ['arrowdown'] });
        let ups = 0;
        let downs = 0;
        // The first repeat of `up` opens an interception, as a menu opening a capture would.
        service.onAction('up').subscribe(() => {
            if (++ups === 2) service.interceptPresses(() => true);
        });
        service.onAction('down').subscribe(() => downs++);
        key('keydown', 'ArrowUp');
        vi.advanceTimersByTime(2000);
        expect(ups).toBe(2);

        const stop = service.interceptPresses(() => false);
        stop();
        key('keydown', 'ArrowDown');
        vi.advanceTimersByTime(300);
        service.interceptPresses(() => true);
        vi.advanceTimersByTime(2000);
        expect(downs).toBe(2);
    });

    it('a replaced interceptor’s stop leaves the new one installed', () => {
        const { service } = setup();
        const first = vi.fn(() => true);
        const second = vi.fn(() => true);
        const stopFirst = service.interceptPresses(first);
        service.interceptPresses(second);
        stopFirst();
        key('keydown', 'x');
        expect(first).not.toHaveBeenCalled();
        expect(second).toHaveBeenCalledOnce();
    });
});
