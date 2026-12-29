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
    LibGamepadHeldInputs,
    LibGamepadInput,
    LibGamepadStick,
    LibGamepadStickDirection,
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
    /** Each stick's direction pressed as a d-pad (left, right), with hysteresis. */
    directions: StickDirections;
}

type StickDirections = readonly [LibGamepadStickDirection | null, LibGamepadStickDirection | null];

/**
 * One physical input, as the action map sees it. `source` names it for the
 * confirm grace (`k:enter`, `b:0`, `s:left-up`): an action holds off a
 * source until that source is let go.
 */
interface Input {
    source: string;
    input: LibGamepadInput;
    button: number;
    device: LibGamepadInputDevice;
    stick?: LibGamepadStickDirection;
    matches(mapping: LibGamepadActionMapping): boolean;
}

const keyInput = (key: string): Input => ({
    source: `k:${key}`,
    input: { kind: 'key', key },
    button: -1,
    device: LibGamepadInputDevice.KEYBOARD,
    matches: m => !!m.keyboard?.includes(key),
});

const buttonInput = (button: number): Input => ({
    source: `b:${button}`,
    input: { kind: 'button', button },
    button,
    device: LibGamepadInputDevice.GAMEPAD,
    matches: m => !!m.gamepad?.buttons?.includes(button),
});

const stickInput = (stick: LibGamepadStickDirection): Input => ({
    source: `s:${stick}`,
    input: { kind: 'stick', stick },
    button: -1,
    device: LibGamepadInputDevice.GAMEPAD,
    stick,
    matches: m => !!m.gamepad?.stick?.includes(stick),
});

/**
 * Handed each fresh press while installed (`interceptPresses`). True claims
 * the press: no action fires for it, its release emits nothing either, and a
 * key's default action is prevented. False lets it through to the actions.
 */
export type LibGamepadPressInterceptor = (input: LibGamepadInput) => boolean;

const NO_DIRECTIONS: StickDirections = [null, null];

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
 * Auto-repeats while a key or button is held (`LIB_GAMEPAD_CONFIG`, or the
 * action's own `repeat`).
 *
 * **Sticks as a d-pad.** A mapping's `gamepad.stick` directions press it like
 * a button, with press/release hysteresis and the same auto-repeat. Each
 * stick presses at most one direction at a time, the dominant axis's.
 *
 * **Confirm grace.** An armed action (`armConfirmGrace()`, or every
 * registration with `confirmRequiresFreshPress`) ignores an input already
 * held until it is let go, and for `confirmGraceMs` after arming ignores a
 * fresh press until that is let go, so the press that closed one screen
 * cannot answer the next. pmd-online's `ConfirmGrace` rule.
 *
 * **Interception.** `interceptPresses()` hands every fresh press to one
 * callback instead of the actions, for a remap screen's capture
 * (`LibGamepadBindingsService.captureNext`).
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
    private readonly held = signal<LibGamepadHeldInputs>({ keys: new Set(), buttons: new Set(), sticks: new Set() });
    private readonly bindingsState = signal<ReadonlyMap<string, Readonly<LibGamepadActionMapping>>>(new Map());

    private readonly activePadIndexView = this.activePadIndexState.asReadonly();
    private readonly deviceFamilyView = computed<LibGamepadDeviceFamily>(() => {
        const id = this.activePadId();
        return id === null ? 'generic' : libGamepadDeviceFamily(id);
    });
    private readonly analogView = this.analogSnapshot.asReadonly();
    private readonly heldView = this.held.asReadonly();
    private readonly heldActionsView = computed<ReadonlySet<string>>(
        () => {
            const { keys, buttons, sticks } = this.held();
            const actions = new Set<string>();
            for (const [action, mapping] of this.bindingsState()) {
                if (
                    mapping.keyboard?.some(k => keys.has(k)) ||
                    mapping.gamepad?.buttons?.some(b => buttons.has(b)) ||
                    mapping.gamepad?.stick?.some(d => sticks.has(d))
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
    /** The on-screen joystick's direction, as the left stick's. */
    private virtualDirection: LibGamepadStickDirection | null = null;
    private readonly pads = new Map<number, PadFrame>();
    /** Confirm grace: per action, the sources held when it was armed (or pressed in its window), until let go. */
    private readonly heldOff = new Map<string, Set<string>>();
    /** Confirm grace: per action, when (`Date.now()`) its window closes. */
    private readonly graceUntil = new Map<string, number>();
    /** The installed interceptor, and when (`Date.now()`) its grace window closes. */
    private interceptor: { onPress: LibGamepadPressInterceptor; graceUntil: number } | null = null;
    /** Sources whose press was swallowed (intercepted): their release emits nothing either. */
    private readonly swallowed = new Set<string>();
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

    /**
     * Registered actions held right now, by any key, pad button, stick
     * direction or on-screen control (physically: an input the confirm grace
     * is holding off still counts).
     */
    get heldActions(): Signal<ReadonlySet<string>> {
        this.ensureStarted();
        return this.heldActionsView;
    }

    /**
     * Every input held right now, registered or not: key tokens (lower-cased,
     * as matched), pad buttons and stick directions, from any pad or
     * on-screen control. An intercepted press counts while it is held, which
     * is how an interceptor that repeats on its own (`libGameDragHandle`'s
     * grab mode) learns that the input it claimed was let go.
     */
    get heldInputs(): Signal<LibGamepadHeldInputs> {
        this.ensureStarted();
        return this.heldView;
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

    /**
     * Register an action with keyboard keys (e.g. ['ArrowUp','w']), gamepad
     * button indices and/or stick directions, and optionally its own repeat.
     * Registering again replaces the mapping; either way it arms the confirm
     * grace when `confirmRequiresFreshPress` or `confirmGraceMs` is set.
     */
    registerAction(action: string, mapping: LibGamepadActionMapping): void {
        this.ensureStarted();
        this.actions.set(action, {
            keyboard: mapping.keyboard?.map(k => k.toLowerCase()),
            gamepad: mapping.gamepad,
            repeat: mapping.repeat,
        });
        this.syncBindings();
        this.arm([action], this.config.confirmRequiresFreshPress, this.config.confirmGraceMs);
    }

    unregisterAction(action: string): void {
        this.actions.delete(action);
        this.forget(action);
        this.syncBindings();
    }

    clearActions(): void {
        for (const action of this.actions.keys()) this.forget(action);
        this.actions.clear();
        this.syncBindings();
    }

    /**
     * Arm the confirm grace on these registered actions (every registered
     * action when omitted): an input already held emits nothing for them,
     * release included, until it is let go, and a running repeat stops. For
     * `graceMs` (default `confirmGraceMs`) a fresh press is held off the same
     * way. Call it when a prompt opens, so the press that opened it, or a
     * mash aimed at what came before, does not answer it.
     */
    armConfirmGrace(actions?: readonly string[], { graceMs = this.config.confirmGraceMs }: { graceMs?: number } = {}): void {
        this.ensureStarted();
        this.arm(actions ?? [...this.actions.keys()], true, graceMs);
    }

    /**
     * Hand every fresh press (a key, pad button, stick direction or on-screen
     * control going down) to `onPress` instead of the actions, until the
     * returned function is called or another interceptor replaces this one.
     * A claimed press fires nothing, and neither does its release, even after
     * the interceptor is gone; a key's default action is prevented both ways.
     *
     * It works like the confirm grace: an input already held is not a press
     * (it reaches `onPress` only once let go and pressed again), and for
     * `graceMs` (default `confirmGraceMs`) a fresh press is swallowed without
     * reaching `onPress`, so the press that opened a capture is not captured.
     * Running repeats stop, and no action repeats while it is installed.
     */
    interceptPresses(
        onPress: LibGamepadPressInterceptor,
        { graceMs = this.config.confirmGraceMs }: { graceMs?: number } = {},
    ): () => void {
        this.ensureStarted();
        const interceptor = { onPress, graceUntil: Date.now() + graceMs };
        this.interceptor = interceptor;
        for (const action of [...this.repeatTimers.keys()]) this.clearRepeat(action);
        return () => {
            if (this.interceptor === interceptor) this.interceptor = null;
        };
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
            this.press(buttonInput(button));
        } else {
            if (!this.heldVirtualButtons.delete(button)) return;
            this.release(buttonInput(button));
        }
        this.syncHeld();
    }

    /**
     * On-screen joystick impersonating the left stick. Emits through the
     * same analog() stream as hardware, and presses `left-*` stick
     * directions like it. (If a physical pad is connected at the same time,
     * its per-frame snapshots win — acceptable: nobody drives both at once.)
     */
    setVirtualStick(x: number, y: number): void {
        const direction = stickDirection('left', x, y, this.virtualDirection, this.config);
        this.changeDirection(this.virtualDirection, direction);
        this.virtualDirection = direction;
        this.syncHeld();
        this.emitAnalog({
            leftStick: this.deadzoneStick(x, y),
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

        if (this.press(keyInput(key))) event.preventDefault();
        this.syncHeld();
    };

    /** Honoured wherever it lands: a key pressed on the page and let go in a text field must not stick. */
    private readonly onKeyUp = (event: KeyboardEvent) => {
        const released = this.releaseKey(keySlot(event));
        if (released === null) return;
        if (released) event.preventDefault();
        this.syncHeld();
    };

    /** Null when the slot was not held; otherwise whether its press had been swallowed. */
    private releaseKey(slot: string): boolean | null {
        const key = this.heldKeys.get(slot);
        if (key === undefined) return null;
        this.heldKeys.delete(slot);
        return this.release(keyInput(key));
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
            // A pad can report fewer buttons than last frame under the same id:
            // one it no longer reports is not pressed, so a held one is let go.
            const count = Math.max(pressed.length, prev?.pressed.length ?? 0);
            for (let i = 0; i < count; i++) {
                const isPressed = pressed[i] ?? false;
                const wasPressed = prev?.pressed[i] ?? false;
                if (isPressed && !wasPressed) {
                    touched = pad.index;
                    this.lastDeviceState.set(LibGamepadInputDevice.GAMEPAD);
                    this.press(buttonInput(i));
                } else if (!isPressed && wasPressed) {
                    this.release(buttonInput(i));
                }
            }

            const prevDirections = prev?.directions ?? NO_DIRECTIONS;
            const directions: StickDirections = [
                stickDirection('left', pad.axes[0] ?? 0, pad.axes[1] ?? 0, prevDirections[0], this.config),
                stickDirection('right', pad.axes[2] ?? 0, pad.axes[3] ?? 0, prevDirections[1], this.config),
            ];
            this.changeDirection(prevDirections[0], directions[0]);
            this.changeDirection(prevDirections[1], directions[1]);

            const sticks = this.observeSticks(pad.axes, prev?.sticks ?? []);
            if (sticks.moved) touched = pad.index;
            this.pads.set(pad.index, { id: pad.id, pressed, sticks: sticks.positions, directions });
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
                leftStick: this.deadzoneStick(pad.axes[0] ?? 0, pad.axes[1] ?? 0),
                rightStick: this.deadzoneStick(pad.axes[2] ?? 0, pad.axes[3] ?? 0),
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
            if (pressed) this.release(buttonInput(button));
        });
        for (const direction of frame.directions) this.changeDirection(direction, null);
    }

    /** A stick's d-pad direction moved from `prev` to `next` (either may be none). */
    private changeDirection(prev: LibGamepadStickDirection | null, next: LibGamepadStickDirection | null): void {
        if (prev === next) return;
        if (prev) this.release(stickInput(prev));
        if (next) {
            this.lastDeviceState.set(LibGamepadInputDevice.GAMEPAD);
            this.press(stickInput(next));
        }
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

    /**
     * An input went down: every action it maps to fires and starts repeating,
     * unless the grace holds it off, or an interceptor takes it first.
     * Returns whether it was swallowed.
     */
    private press(input: Input): boolean {
        const now = Date.now();
        const interceptor = this.interceptor;
        if (interceptor && (now < interceptor.graceUntil || interceptor.onPress(input.input))) {
            this.swallowed.add(input.source);
            return true;
        }
        for (const [action, mapping] of this.actions) {
            if (!input.matches(mapping)) continue;
            const until = this.graceUntil.get(action);
            if (until !== undefined && now >= until) this.graceUntil.delete(action);
            else if (until !== undefined) this.holdOff(action, input.source);
            if (this.heldOff.get(action)?.has(input.source)) continue;
            const fire = () => this.emit(action, 'down', input);
            fire();
            // A subscriber may have opened an interception on this very press.
            if (!this.interceptor) this.scheduleRepeat(action, mapping, fire);
        }
        return false;
    }

    /**
     * An input went up: its actions stop repeating and fire `up`, except
     * where the grace was holding it off or its press was swallowed. Returns
     * whether it was swallowed.
     */
    private release(input: Input): boolean {
        const swallowed = this.swallowed.delete(input.source);
        for (const [action, mapping] of this.actions) {
            if (!input.matches(mapping)) continue;
            const off = this.heldOff.get(action);
            if (off?.delete(input.source)) {
                if (off.size === 0) this.heldOff.delete(action);
                continue;
            }
            if (swallowed) continue;
            this.clearRepeat(action);
            this.emit(action, 'up', input);
        }
        return swallowed;
    }

    /** Confirm grace: `fresh` holds off what is held now; `graceMs` > 0 opens the window. */
    private arm(actions: readonly string[], fresh: boolean, graceMs: number): void {
        const held = fresh ? this.currentHeld() : null;
        const until = Date.now() + graceMs;
        for (const action of actions) {
            const mapping = this.actions.get(action);
            if (!mapping) continue;
            if (graceMs > 0) this.graceUntil.set(action, until);
            if (!held) continue;
            const sources = [
                ...[...held.keys].map(keyInput),
                ...[...held.buttons].map(buttonInput),
                ...[...held.sticks].map(stickInput),
            ].filter(input => input.matches(mapping));
            if (sources.length === 0) continue;
            for (const input of sources) this.holdOff(action, input.source);
            this.clearRepeat(action);
        }
    }

    private holdOff(action: string, source: string): void {
        let off = this.heldOff.get(action);
        if (!off) this.heldOff.set(action, (off = new Set()));
        off.add(source);
    }

    /** An action going away takes its repeat and grace with it. */
    private forget(action: string): void {
        this.clearRepeat(action);
        this.heldOff.delete(action);
        this.graceUntil.delete(action);
    }

    private emit(action: string, type: 'down' | 'up', input: Input): void {
        const event: LibGamepadButtonEvent = {
            action,
            type,
            button: input.button,
            device: input.device,
            timestamp: Date.now(),
        };
        if (input.stick) event.stick = input.stick;
        this.buttonEvents$$.next(event);
    }

    private scheduleRepeat(action: string, mapping: LibGamepadActionMapping, fire: () => void): void {
        this.clearRepeat(action);
        const repeat = mapping.repeat ?? {
            delayMs: this.config.repeatDelayMs,
            intervalMs: this.config.repeatIntervalMs,
        };
        if (repeat === false) return;
        // An interception opened by a repeat's own subscriber ends the repeat.
        const tick = (): boolean => {
            if (!this.interceptor) fire();
            if (!this.interceptor) return true;
            this.clearRepeat(action);
            return false;
        };
        const id = setTimeout(() => {
            this.repeatTimers.delete(action);
            if (tick()) this.repeatTimers.set(action, { id: setInterval(tick, repeat.intervalMs), interval: true });
        }, repeat.delayMs);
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

    private currentHeld(): LibGamepadHeldInputs {
        const keys = new Set(this.heldKeys.values());
        const buttons = new Set(this.heldVirtualButtons);
        const sticks = new Set<LibGamepadStickDirection>();
        if (this.virtualDirection) sticks.add(this.virtualDirection);
        for (const frame of this.pads.values()) {
            frame.pressed.forEach((pressed, button) => {
                if (pressed) buttons.add(button);
            });
            for (const direction of frame.directions) if (direction) sticks.add(direction);
        }
        return { keys, buttons, sticks };
    }

    private syncHeld(): void {
        const next = this.currentHeld();
        const prev = this.held();
        if (sameSet(prev.keys, next.keys) && sameSet(prev.buttons, next.buttons) && sameSet(prev.sticks, next.sticks)) {
            return;
        }
        this.held.set(next);
    }

    /** A trigger's value, or one stick axis under the `axial` shape. */
    private deadzone(v: number): number {
        return Math.abs(v) < this.config.deadzone ? 0 : v;
    }

    /** One stick, under `deadzoneShape`: per axis, or radial and rescaled to ramp from the circle's edge. */
    private deadzoneStick(x: number, y: number): { x: number; y: number } {
        if (this.config.deadzoneShape !== 'radial') return { x: this.deadzone(x), y: this.deadzone(y) };
        return radialDeadzone(x, y, this.config.deadzone);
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

/**
 * The d-pad direction a stick presses, with hysteresis: the held direction
 * stays until the stick falls back below `stickRelease` along it; otherwise
 * the dominant axis presses once it reaches `stickPress`. Raw axes (no
 * deadzone), so the thresholds mean the same under either deadzone shape.
 */
function stickDirection(
    stick: LibGamepadStick,
    x: number,
    y: number,
    held: LibGamepadStickDirection | null,
    { stickPress, stickRelease }: { stickPress: number; stickRelease: number },
): LibGamepadStickDirection | null {
    if (held) {
        const along = held.endsWith('-up') ? -y : held.endsWith('-down') ? y : held.endsWith('-left') ? -x : x;
        if (along >= stickRelease) return held;
    }
    const ax = Math.abs(x);
    const ay = Math.abs(y);
    if (Math.max(ax, ay) < stickPress) return null;
    if (ax > ay) return x > 0 ? `${stick}-right` : `${stick}-left`;
    return y > 0 ? `${stick}-down` : `${stick}-up`;
}

/**
 * Zero inside a circle of radius `deadzone`; outside it, keep the direction
 * and map the magnitude from [deadzone, 1] onto [0, 1] (capped at 1: some
 * pads report a corner past the unit circle).
 */
function radialDeadzone(x: number, y: number, deadzone: number): { x: number; y: number } {
    const magnitude = Math.hypot(x, y);
    if (magnitude === 0 || magnitude < deadzone || deadzone >= 1) return { x: 0, y: 0 };
    const scale = Math.min(1, (magnitude - deadzone) / (1 - deadzone)) / magnitude;
    // `+ 0` turns -0 into 0.
    return { x: x * scale + 0, y: y * scale + 0 };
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
