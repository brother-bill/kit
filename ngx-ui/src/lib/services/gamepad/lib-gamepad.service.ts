import type { OnDestroy} from '@angular/core';
import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import type { Observable} from 'rxjs';
import { Subject } from 'rxjs';
import { filter } from 'rxjs/operators';
import type {
    LibAnalogState,
    LibGamepadActionMapping,
    LibGamepadButtonEvent} from './lib-gamepad.types';
import {
    LibGamepadInputDevice,
} from './lib-gamepad.types';

interface PadFrame {
    pressed: boolean[];
    axes: number[];
}

const DEADZONE = 0.15;
const REPEAT_DELAY_MS = 250;

/**
 * Browser-native Gamepad API + keyboard service. Phaser-free.
 *
 * Polls `navigator.getGamepads()` each animation frame and emits unified
 * down/up events for actions that were registered via `registerAction()`.
 *
 * Auto-repeats while a button is held, throttled at REPEAT_DELAY_MS.
 */
@Injectable({ providedIn: 'root' })
export class LibGamepadService implements OnDestroy {
    private readonly document = inject(DOCUMENT);

    private readonly buttonEvents$$ = new Subject<LibGamepadButtonEvent>();
    private readonly analog$$ = new Subject<LibAnalogState>();

    readonly connected = signal(false);
    readonly lastDevice = signal<LibGamepadInputDevice>(LibGamepadInputDevice.KEYBOARD);

    private readonly actions = new Map<string, LibGamepadActionMapping>();
    private readonly repeatTimers = new Map<string, number>();
    private readonly heldKeys = new Set<string>();
    private readonly heldButtons = new Set<number>();
    private readonly heldVirtualButtons = new Set<number>();
    private prevFrame: PadFrame = { pressed: [], axes: [] };
    private rafId = 0;
    private started = false;

    constructor() {
        this.start();
    }

    ngOnDestroy(): void {
        this.stop();
    }

    /** Register an action with keyboard keys (e.g. ['ArrowUp','w']) and/or gamepad button indices. */
    registerAction(action: string, mapping: LibGamepadActionMapping): void {
        this.actions.set(action, {
            keyboard: mapping.keyboard?.map(k => k.toLowerCase()),
            gamepad: mapping.gamepad,
        });
    }

    unregisterAction(action: string): void {
        this.actions.delete(action);
        this.clearRepeat(action);
    }

    clearActions(): void {
        for (const action of this.actions.keys()) this.clearRepeat(action);
        this.actions.clear();
    }

    /** All raw button events (down/up) with their action name and source device. */
    buttonEvents(): Observable<LibGamepadButtonEvent> {
        return this.buttonEvents$$.asObservable();
    }

    /** Convenience: only `down` events (includes auto-repeat) for a single action. */
    onAction(action: string): Observable<LibGamepadButtonEvent> {
        return this.buttonEvents$$.pipe(
            filter(e => e.action === action && e.type === 'down'),
        );
    }

    /** Stick + trigger snapshot stream, emitted only when values change. */
    analog(): Observable<LibAnalogState> {
        return this.analog$$.asObservable();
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
            this.lastDevice.set(LibGamepadInputDevice.GAMEPAD);
            this.fireGamepadButton(button, 'down');
        } else {
            if (!this.heldVirtualButtons.delete(button)) return;
            this.fireGamepadButton(button, 'up');
        }
    }

    /**
     * On-screen joystick impersonating the left stick. Emits through the
     * same analog() stream as hardware. (If a physical pad is connected at
     * the same time, its per-frame snapshots win — acceptable: nobody
     * drives both at once.)
     */
    setVirtualStick(x: number, y: number): void {
        const analog: LibAnalogState = {
            leftStick: { x: applyDeadzone(x), y: applyDeadzone(y) },
            rightStick: { x: 0, y: 0 },
            triggers: { left: 0, right: 0 },
        };
        if (this.analogChanged(analog)) this.analog$$.next(analog);
    }

    private start(): void {
        if (this.started || typeof window === 'undefined') return;
        this.started = true;

        const win = this.document.defaultView;
        if (!win) return;

        win.addEventListener('gamepadconnected', this.onPadConnected);
        win.addEventListener('gamepaddisconnected', this.onPadDisconnected);
        this.document.addEventListener('keydown', this.onKeyDown);
        this.document.addEventListener('keyup', this.onKeyUp);

        this.poll();
    }

    private stop(): void {
        this.started = false;
        const win = this.document.defaultView;
        if (win) {
            win.removeEventListener('gamepadconnected', this.onPadConnected);
            win.removeEventListener('gamepaddisconnected', this.onPadDisconnected);
            win.cancelAnimationFrame(this.rafId);
        }
        this.document.removeEventListener('keydown', this.onKeyDown);
        this.document.removeEventListener('keyup', this.onKeyUp);
        for (const id of this.repeatTimers.values()) clearInterval(id);
        this.repeatTimers.clear();
    }

    private readonly onPadConnected = () => this.connected.set(true);
    private readonly onPadDisconnected = () => {
        if (!this.activePad()) this.connected.set(false);
    };

    private readonly onKeyDown = (event: KeyboardEvent) => {
        if (isEditableTarget(event.target)) return;
        const key = event.key.toLowerCase();
        if (this.heldKeys.has(key)) return;
        this.heldKeys.add(key);
        this.lastDevice.set(LibGamepadInputDevice.KEYBOARD);

        for (const [action, mapping] of this.actions) {
            if (mapping.keyboard?.includes(key)) {
                this.emit(action, 'down', -1, LibGamepadInputDevice.KEYBOARD);
                this.scheduleRepeat(action, () =>
                    this.emit(action, 'down', -1, LibGamepadInputDevice.KEYBOARD),
                );
            }
        }
    };

    private readonly onKeyUp = (event: KeyboardEvent) => {
        if (isEditableTarget(event.target)) return;
        const key = event.key.toLowerCase();
        if (!this.heldKeys.delete(key)) return;
        for (const [action, mapping] of this.actions) {
            if (mapping.keyboard?.includes(key)) {
                this.clearRepeat(action);
                this.emit(action, 'up', -1, LibGamepadInputDevice.KEYBOARD);
            }
        }
    };

    private poll = (): void => {
        if (!this.started) return;
        const win = this.document.defaultView!;
        const pad = this.activePad();

        if (pad) {
            this.connected.set(true);
            const pressed = pad.buttons.map(b => b.pressed);
            const prev = this.prevFrame.pressed;

            for (let i = 0; i < pressed.length; i++) {
                const isPressed = pressed[i];
                const wasPressed = prev[i] ?? false;
                if (isPressed && !wasPressed) {
                    this.heldButtons.add(i);
                    this.lastDevice.set(LibGamepadInputDevice.GAMEPAD);
                    this.fireGamepadButton(i, 'down');
                } else if (!isPressed && wasPressed) {
                    this.heldButtons.delete(i);
                    this.fireGamepadButton(i, 'up');
                }
            }

            const analog: LibAnalogState = {
                leftStick: {
                    x: applyDeadzone(pad.axes[0] ?? 0),
                    y: applyDeadzone(pad.axes[1] ?? 0),
                },
                rightStick: {
                    x: applyDeadzone(pad.axes[2] ?? 0),
                    y: applyDeadzone(pad.axes[3] ?? 0),
                },
                triggers: {
                    left: applyDeadzone(pad.buttons[6]?.value ?? 0),
                    right: applyDeadzone(pad.buttons[7]?.value ?? 0),
                },
            };
            if (this.analogChanged(analog)) this.analog$$.next(analog);

            this.prevFrame = { pressed, axes: [...pad.axes] };
        }

        this.rafId = win.requestAnimationFrame(this.poll);
    };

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
        const id = window.setInterval(fire, REPEAT_DELAY_MS);
        this.repeatTimers.set(action, id);
    }

    private clearRepeat(action: string): void {
        const id = this.repeatTimers.get(action);
        if (id !== undefined) {
            clearInterval(id);
            this.repeatTimers.delete(action);
        }
    }

    private activePad(): Gamepad | null {
        // jsdom (unit tests) has navigator but no Gamepad API
        if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
            return null;
        }
        const pads = navigator.getGamepads();
        for (const p of pads) if (p && p.connected) return p;
        return null;
    }

    private lastAnalog: LibAnalogState | null = null;
    private analogChanged(next: LibAnalogState): boolean {
        const prev = this.lastAnalog;
        if (!prev) {
            this.lastAnalog = next;
            return true;
        }
        const same =
            prev.leftStick.x === next.leftStick.x &&
            prev.leftStick.y === next.leftStick.y &&
            prev.rightStick.x === next.rightStick.x &&
            prev.rightStick.y === next.rightStick.y &&
            prev.triggers.left === next.triggers.left &&
            prev.triggers.right === next.triggers.right;
        if (!same) {
            this.lastAnalog = next;
            return true;
        }
        return false;
    }
}

function applyDeadzone(v: number): number {
    return Math.abs(v) < DEADZONE ? 0 : v;
}

function isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    return target.isContentEditable;
}
