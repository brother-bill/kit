import type { OnDestroy, Signal, WritableSignal } from '@angular/core';
import { DOCUMENT, Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import type { Observable } from 'rxjs';
import { Subject, defer } from 'rxjs';
import { filter } from 'rxjs/operators';
import { LIB_GAMEPAD_CONFIG } from './lib-gamepad.config';
import { libGamepadDeviceFamily } from './lib-gamepad-family';
import type {
    LibAnalogState,
    LibGamepadActionMapping,
    LibGamepadButtonEvent,
    LibGamepadDeviceFamily,
} from './lib-gamepad.types';
import { LibGamepadInputDevice } from './lib-gamepad.types';

/** One connected pad as the last frame saw it. */
interface PadFrame {
    id: string;
    pressed: boolean[];
    /**
     * Each stick's last MEANINGFUL position (x, y pairs), not its last
     * frame: a slow deliberate push counts as touching the pad, a resting
     * stick's jitter does not.
     */
    sticks: number[];
}

/** What is held right now, by source: keyboard tokens and pad buttons (any pad, or on-screen). */
interface HeldInputs {
    keys: ReadonlySet<string>;
    buttons: ReadonlySet<number>;
}

const NEUTRAL_ANALOG: LibAnalogState = {
    leftStick: { x: 0, y: 0 },
    rightStick: { x: 0, y: 0 },
    triggers: { left: 0, right: 0 },
};

/**
 * Browser-native Gamepad API + keyboard service. Phaser-free.
 *
 * Polls `navigator.getGamepads()` each animation frame and emits unified
 * down/up events for actions that were registered via `registerAction()`.
 * Auto-repeats while a key or button is held (`LIB_GAMEPAD_CONFIG`).
 *
 * **Lazy.** Constructing it does nothing. It starts listening on the first
 * `registerAction()`, the first subscriber to one of its streams, or the
 * first read of one of its signals. Its frame loop then runs only while a
 * pad is connected and the page is visible (`gamepadconnected` and
 * `visibilitychange` restart it), and never on the server or where there is
 * no Gamepad API (jsdom): the keyboard still works there.
 *
 * **Every pad.** Each connected pad's buttons fire actions. The active pad,
 * whose sticks feed `analog()`, is the one last touched (a fresh press, or a
 * stick pushed past the deadzone), or the first connected until one is.
 */
@Injectable({ providedIn: 'root' })
export class LibGamepadService implements OnDestroy {
    private readonly document = inject(DOCUMENT);
    private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
    private readonly config = inject(LIB_GAMEPAD_CONFIG);

    private readonly buttonEvents$$ = new Subject<LibGamepadButtonEvent>();
    private readonly analog$$ = new Subject<LibAnalogState>();

    private readonly connectedState = signal(false);
    private readonly lastDeviceState = signal<LibGamepadInputDevice>(LibGamepadInputDevice.KEYBOARD);
    private readonly activePadIndexState = signal<number | null>(null);
    private readonly activePadId = signal<string | null>(null);
    private readonly analogSnapshot = signal<LibAnalogState>(NEUTRAL_ANALOG);
    private readonly held = signal<HeldInputs>({ keys: new Set(), buttons: new Set() });
    private readonly bindingsState = signal<ReadonlyMap<string, Readonly<LibGamepadActionMapping>>>(new Map());

    private readonly activePadIndexView = this.activePadIndexState.asReadonly();
    private readonly deviceFamilyView = computed<LibGamepadDeviceFamily>(() => {
        const id = this.activePadId();
        return id === null ? 'generic' : libGamepadDeviceFamily(id);
    });
    private readonly analogView = this.analogSnapshot.asReadonly();
    private readonly heldActionsView = computed<ReadonlySet<string>>(
        () => {
            const { keys, buttons } = this.held();
            const actions = new Set<string>();
            for (const [action, mapping] of this.bindingsState()) {
                if (
                    mapping.keyboard?.some(k => keys.has(k)) ||
                    mapping.gamepad?.buttons?.some(b => buttons.has(b))
                ) {
                    actions.add(action);
                }
            }
            return actions;
        },
        { equal: sameSet },
    );
    private readonly bindingsView = this.bindingsState.asReadonly();

    private readonly actions = new Map<string, LibGamepadActionMapping>();
    /** The pending first repeat (a timeout), then the repeat itself (an interval). */
    private readonly repeatTimers = new Map<string, { id: ReturnType<typeof setTimeout>; interval: boolean }>();
    /** `KeyboardEvent.code` (or the key, for a synthetic event with none) → the key token it pressed. */
    private readonly heldKeys = new Map<string, string>();
    private readonly heldVirtualButtons = new Set<number>();
    private readonly pads = new Map<number, PadFrame>();
    private rafId = 0;
    private started = false;
    private destroyed = false;

    /** True while any pad is connected. */
    get connected(): WritableSignal<boolean> {
        this.ensureStarted();
        return this.connectedState;
    }

    /** The device behind the latest key or button press (on-screen buttons count as GAMEPAD). */
    get lastDevice(): WritableSignal<LibGamepadInputDevice> {
        this.ensureStarted();
        return this.lastDeviceState;
    }

    /** `Gamepad.index` of the active pad (the one last touched), or null with none connected. */
    get activePadIndex(): Signal<number | null> {
        this.ensureStarted();
        return this.activePadIndexView;
    }

    /** The active pad's maker, for glyphs; `generic` with none connected. */
    get deviceFamily(): Signal<LibGamepadDeviceFamily> {
        this.ensureStarted();
        return this.deviceFamilyView;
    }

    /** The latest `analog()` snapshot (neutral before the first). */
    get analogState(): Signal<LibAnalogState> {
        this.ensureStarted();
        return this.analogView;
    }

    /** Registered actions held right now, by any key, pad button or on-screen button. */
    get heldActions(): Signal<ReadonlySet<string>> {
        this.ensureStarted();
        return this.heldActionsView;
    }

    /** The registered action → keys/buttons map (keys lower-cased, as matched). */
    get bindings(): Signal<ReadonlyMap<string, Readonly<LibGamepadActionMapping>>> {
        this.ensureStarted();
        return this.bindingsView;
    }

    ngOnDestroy(): void {
        this.destroyed = true;
        this.stop();
    }

    /** Register an action with keyboard keys (e.g. ['ArrowUp','w']) and/or gamepad button indices. */
    registerAction(action: string, mapping: LibGamepadActionMapping): void {
        this.ensureStarted();
        this.actions.set(action, {
            keyboard: mapping.keyboard?.map(k => k.toLowerCase()),
            gamepad: mapping.gamepad,
        });
        this.syncBindings();
    }

    unregisterAction(action: string): void {
        this.actions.delete(action);
        this.clearRepeat(action);
        this.syncBindings();
    }

    clearActions(): void {
        for (const action of this.actions.keys()) this.clearRepeat(action);
        this.actions.clear();
        this.syncBindings();
    }

    /** All raw button events (down/up) with their action name and source device. */
    buttonEvents(): Observable<LibGamepadButtonEvent> {
        return defer(() => {
            this.ensureStarted();
            return this.buttonEvents$$;
        });
    }

    /** Convenience: only `down` events (includes auto-repeat) for a single action. */
    onAction(action: string): Observable<LibGamepadButtonEvent> {
        return this.buttonEvents().pipe(
            filter(e => e.action === action && e.type === 'down'),
        );
    }

    /** Stick + trigger snapshot stream, emitted only when values change. */
    analog(): Observable<LibAnalogState> {
        return defer(() => {
            this.ensureStarted();
            return this.analog$$;
        });
    }

    /**
     * On-screen (touch) controls impersonating a gamepad button. Fires the
     * exact same action events + auto-repeat as a physical press, tagged
     * GAMEPAD so existing per-device consumer gates keep working.
     */
    setVirtualButton(button: number, pressed: boolean): void {
        if (pressed) {
            if (this.heldVirtualButtons.has(button)) return;
            this.heldVirtualButtons.add(button);
            this.lastDeviceState.set(LibGamepadInputDevice.GAMEPAD);
            this.fireGamepadButton(button, 'down');
        } else {
            if (!this.heldVirtualButtons.delete(button)) return;
            this.fireGamepadButton(button, 'up');
        }
        this.syncHeld();
    }

    /**
     * On-screen joystick impersonating the left stick. Emits through the
     * same analog() stream as hardware. (If a physical pad is connected at
     * the same time, its per-frame snapshots win — acceptable: nobody
     * drives both at once.)
     */
    setVirtualStick(x: number, y: number): void {
        this.emitAnalog({
            leftStick: { x: this.deadzone(x), y: this.deadzone(y) },
            rightStick: { x: 0, y: 0 },
            triggers: { left: 0, right: 0 },
        });
    }

    private ensureStarted(): void {
        if (this.started || this.destroyed || !this.isBrowser) return;
        const win = this.document.defaultView;
        if (!win) return;
        this.started = true;

        win.addEventListener('gamepadconnected', this.onPadConnected);
        win.addEventListener('gamepaddisconnected', this.onPadDisconnected);
        win.addEventListener('blur', this.onBlur);
        this.document.addEventListener('keydown', this.onKeyDown);
        this.document.addEventListener('keyup', this.onKeyUp);
        this.document.addEventListener('visibilitychange', this.onVisibilityChange);

        // One look for pads already connected (their connect event may have
        // fired before anyone listened). No pad: the loop stops there until
        // `gamepadconnected`.
        this.scheduleFrame(true);
    }

    private stop(): void {
        this.started = false;
        const win = this.document.defaultView;
        if (win) {
            win.removeEventListener('gamepadconnected', this.onPadConnected);
            win.removeEventListener('gamepaddisconnected', this.onPadDisconnected);
            win.removeEventListener('blur', this.onBlur);
        }
        this.cancelFrame();
        this.document.removeEventListener('keydown', this.onKeyDown);
        this.document.removeEventListener('keyup', this.onKeyUp);
        this.document.removeEventListener('visibilitychange', this.onVisibilityChange);
        for (const action of [...this.repeatTimers.keys()]) this.clearRepeat(action);
    }

    private readonly onPadConnected = () => {
        if (this.hasGamepadApi()) this.poll();
        else this.connectedState.set(true);
    };

    private readonly onPadDisconnected = () => {
        if (this.hasGamepadApi()) this.poll();
        else this.connectedState.set(false);
    };

    private readonly onVisibilityChange = () => {
        if (this.document.hidden) this.cancelFrame();
        else this.scheduleFrame(true);
    };

    /** A key let go in another window never sends its keyup here. */
    private readonly onBlur = () => {
        for (const slot of [...this.heldKeys.keys()]) this.releaseKey(slot);
        this.syncHeld();
    };

    private readonly onKeyDown = (event: KeyboardEvent) => {
        if (isEditableTarget(event.target)) return;
        const slot = keySlot(event);
        if (this.heldKeys.has(slot)) return;
        const key = event.key.toLowerCase();
        this.heldKeys.set(slot, key);
        this.lastDeviceState.set(LibGamepadInputDevice.KEYBOARD);

        for (const [action, mapping] of this.actions) {
            if (mapping.keyboard?.includes(key)) {
                this.emit(action, 'down', -1, LibGamepadInputDevice.KEYBOARD);
                this.scheduleRepeat(action, () =>
                    this.emit(action, 'down', -1, LibGamepadInputDevice.KEYBOARD),
                );
            }
        }
        this.syncHeld();
    };

    /** Honoured wherever it lands: a key pressed on the page and let go in a text field must not stick. */
    private readonly onKeyUp = (event: KeyboardEvent) => {
        if (!this.releaseKey(keySlot(event))) return;
        this.syncHeld();
    };

    private releaseKey(slot: string): boolean {
        const key = this.heldKeys.get(slot);
        if (key === undefined) return false;
        this.heldKeys.delete(slot);
        for (const [action, mapping] of this.actions) {
            if (mapping.keyboard?.includes(key)) {
                this.clearRepeat(action);
                this.emit(action, 'up', -1, LibGamepadInputDevice.KEYBOARD);
            }
        }
        return true;
    }

    /** One frame: every connected pad's edges, the active pad's sticks. Also callable directly. */
    private poll = (): void => {
        // Called by hand (an event, a spec) with a frame pending: one loop, not two.
        this.cancelFrame();
        if (this.destroyed) return;
        this.observePads(this.connectedPads());
        this.scheduleFrame();
    };

    private observePads(pads: readonly Gamepad[]): void {
        const hadPads = this.pads.size > 0;
        const seen = new Set<number>();
        let touched: number | null = null;

        for (const pad of pads) {
            seen.add(pad.index);
            let prev = this.pads.get(pad.index);
            if (prev && prev.id !== pad.id) {
                // Another pad took the slot: the old one let go of everything.
                this.releasePad(prev);
                prev = undefined;
            }

            const pressed = pad.buttons.map(b => b.pressed);
            for (let i = 0; i < pressed.length; i++) {
                const isPressed = pressed[i];
                const wasPressed = prev?.pressed[i] ?? false;
                if (isPressed && !wasPressed) {
                    touched = pad.index;
                    this.lastDeviceState.set(LibGamepadInputDevice.GAMEPAD);
                    this.fireGamepadButton(i, 'down');
                } else if (!isPressed && wasPressed) {
                    this.fireGamepadButton(i, 'up');
                }
            }

            const sticks = this.observeSticks(pad.axes, prev?.sticks ?? []);
            if (sticks.moved) touched = pad.index;
            this.pads.set(pad.index, { id: pad.id, pressed, sticks: sticks.positions });
        }

        for (const [index, prev] of this.pads) {
            if (seen.has(index)) continue;
            this.pads.delete(index);
            this.releasePad(prev);
        }

        let active = touched ?? this.activePadIndexState();
        if (active === null || !this.pads.has(active)) active = pads.length > 0 ? pads[0].index : null;
        this.activePadIndexState.set(active);
        this.activePadId.set(active === null ? null : (this.pads.get(active)?.id ?? null));
        this.connectedState.set(this.pads.size > 0);
        this.syncHeld();

        const pad = pads.find(p => p.index === active);
        if (pad) {
            this.emitAnalog({
                leftStick: {
                    x: this.deadzone(pad.axes[0] ?? 0),
                    y: this.deadzone(pad.axes[1] ?? 0),
                },
                rightStick: {
                    x: this.deadzone(pad.axes[2] ?? 0),
                    y: this.deadzone(pad.axes[3] ?? 0),
                },
                triggers: {
                    left: this.deadzone(pad.buttons[6]?.value ?? 0),
                    right: this.deadzone(pad.buttons[7]?.value ?? 0),
                },
            });
        } else if (hadPads) {
            // The last pad went away mid-push: nothing is pushing any more.
            this.emitAnalog(NEUTRAL_ANALOG);
        }
    }

    /**
     * pmd-online's touch rule (`InputDeviceService.observeGamepads`): a
     * stick touches the pad when it leaves the deadzone, or moves a
     * deadzone's length from where it last meaningfully was.
     */
    private observeSticks(axes: readonly number[], prev: readonly number[]): { positions: number[]; moved: boolean } {
        const deadzone = this.config.deadzone;
        const positions: number[] = [];
        let moved = false;
        for (let i = 0; i < axes.length; i += 2) {
            const x = axes[i] ?? 0;
            const y = axes[i + 1] ?? 0;
            const px = prev[i] ?? 0;
            const py = prev[i + 1] ?? 0;
            const active = Math.hypot(x, y) >= deadzone;
            const stepped = active && ((px === 0 && py === 0) || Math.hypot(x - px, y - py) >= deadzone);
            moved ||= stepped;
            positions.push(active ? (stepped ? x : px) : 0, active ? (stepped ? y : py) : 0);
        }
        return { positions, moved };
    }

    /** A pad that went away (or lost its slot) lets go of what it held. */
    private releasePad(frame: PadFrame): void {
        frame.pressed.forEach((pressed, button) => {
            if (pressed) this.fireGamepadButton(button, 'up');
        });
    }

    private connectedPads(): Gamepad[] {
        if (!this.hasGamepadApi()) return [];
        return Array.from(navigator.getGamepads()).filter((p): p is Gamepad => !!p && p.connected);
    }

    private hasGamepadApi(): boolean {
        // jsdom (unit tests) has navigator but no Gamepad API
        return typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function';
    }

    /** Run the loop while it has a pad to read and a visible page; `rescan` looks once even with no pad known. */
    private scheduleFrame(rescan = false): void {
        this.cancelFrame();
        const win = this.document.defaultView;
        if (!this.started || !win || this.document.hidden || !this.hasGamepadApi()) return;
        if (!rescan && this.pads.size === 0) return;
        this.rafId = win.requestAnimationFrame(this.poll);
    }

    private cancelFrame(): void {
        if (this.rafId) this.document.defaultView?.cancelAnimationFrame(this.rafId);
        this.rafId = 0;
    }

    private fireGamepadButton(button: number, type: 'down' | 'up'): void {
        for (const [action, mapping] of this.actions) {
            if (mapping.gamepad?.buttons?.includes(button)) {
                if (type === 'down') {
                    this.emit(action, 'down', button, LibGamepadInputDevice.GAMEPAD);
                    this.scheduleRepeat(action, () =>
                        this.emit(action, 'down', button, LibGamepadInputDevice.GAMEPAD),
                    );
                } else {
                    this.clearRepeat(action);
                    this.emit(action, 'up', button, LibGamepadInputDevice.GAMEPAD);
                }
            }
        }
    }

    private emit(
        action: string,
        type: 'down' | 'up',
        button: number,
        device: LibGamepadInputDevice,
    ): void {
        this.buttonEvents$$.next({ action, type, button, device, timestamp: Date.now() });
    }

    private scheduleRepeat(action: string, fire: () => void): void {
        this.clearRepeat(action);
        const id = setTimeout(() => {
            fire();
            this.repeatTimers.set(action, {
                id: setInterval(fire, this.config.repeatIntervalMs),
                interval: true,
            });
        }, this.config.repeatDelayMs);
        this.repeatTimers.set(action, { id, interval: false });
    }

    private clearRepeat(action: string): void {
        const timer = this.repeatTimers.get(action);
        if (timer === undefined) return;
        if (timer.interval) clearInterval(timer.id);
        else clearTimeout(timer.id);
        this.repeatTimers.delete(action);
    }

    private syncBindings(): void {
        this.bindingsState.set(new Map(this.actions));
    }

    private syncHeld(): void {
        const keys = new Set(this.heldKeys.values());
        const buttons = new Set(this.heldVirtualButtons);
        for (const frame of this.pads.values()) {
            frame.pressed.forEach((pressed, button) => {
                if (pressed) buttons.add(button);
            });
        }
        const prev = this.held();
        if (sameSet(prev.keys, keys) && sameSet(prev.buttons, buttons)) return;
        this.held.set({ keys, buttons });
    }

    private deadzone(v: number): number {
        return Math.abs(v) < this.config.deadzone ? 0 : v;
    }

    private lastAnalog: LibAnalogState | null = null;
    private emitAnalog(next: LibAnalogState): void {
        const prev = this.lastAnalog;
        if (
            prev &&
            prev.leftStick.x === next.leftStick.x &&
            prev.leftStick.y === next.leftStick.y &&
            prev.rightStick.x === next.rightStick.x &&
            prev.rightStick.y === next.rightStick.y &&
            prev.triggers.left === next.triggers.left &&
            prev.triggers.right === next.triggers.right
        ) {
            return;
        }
        this.lastAnalog = next;
        this.analogSnapshot.set(next);
        this.analog$$.next(next);
    }
}

/** Filed under the physical key, so its keyup clears it even when Shift changed `key` in between. */
function keySlot(event: KeyboardEvent): string {
    return event.code || `key:${event.key.toLowerCase()}`;
}

function sameSet<T>(a: ReadonlySet<T>, b: ReadonlySet<T>): boolean {
    if (a.size !== b.size) return false;
    for (const v of a) if (!b.has(v)) return false;
    return true;
}

function isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    return target.isContentEditable;
}
