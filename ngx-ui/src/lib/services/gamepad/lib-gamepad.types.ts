export enum LibGamepadInputDevice {
    KEYBOARD = 'keyboard',
    GAMEPAD = 'gamepad',
}

/** Which maker's layout a pad has, for glyphs (`libGamepadDeviceFamily`). */
export type LibGamepadDeviceFamily = 'xbox' | 'playstation' | 'nintendo' | 'generic';

export interface LibAnalogState {
    leftStick: { x: number; y: number };
    rightStick: { x: number; y: number };
    triggers: { left: number; right: number };
}

export interface LibGamepadButtonEvent {
    type: 'down' | 'up';
    action: string;
    /** The pad button's index; -1 for a key or a stick direction. */
    button: number;
    device: LibGamepadInputDevice;
    timestamp: number;
    /** Set when a stick direction (stick-as-d-pad) caused the event. */
    stick?: LibGamepadStickDirection;
}

/** Standard mapping: axes 0/1 are the left stick, 2/3 the right. */
export type LibGamepadStick = 'left' | 'right';

/**
 * A stick pushed one way, read as a d-pad press (`gamepad.stick` on a
 * mapping). Up is the stick pushed away from the player (a negative y axis).
 */
export type LibGamepadStickDirection = `${LibGamepadStick}-${'up' | 'down' | 'left' | 'right'}`;

/**
 * One physical input, as a binding names it: a key token (`KeyboardEvent.key`,
 * lower-cased), a pad button index, or a stick direction. What
 * `LibGamepadBindingsService.captureNext` resolves to.
 */
export type LibGamepadInput =
    | { kind: 'key'; key: string }
    | { kind: 'button'; button: number }
    | { kind: 'stick'; stick: LibGamepadStickDirection };

/**
 * What is held right now, by source (`LibGamepadService.heldInputs`): key
 * tokens (`KeyboardEvent.key`, lower-cased), pad button indices and stick
 * directions, from any pad or on-screen control.
 */
export interface LibGamepadHeldInputs {
    keys: ReadonlySet<string>;
    buttons: ReadonlySet<number>;
    sticks: ReadonlySet<LibGamepadStickDirection>;
}

/** A held input's auto-repeat: the first repeat after `delayMs`, then every `intervalMs`. */
export interface LibGamepadRepeat {
    delayMs: number;
    intervalMs: number;
}

export interface LibGamepadActionMapping {
    keyboard?: string[];
    gamepad?: {
        buttons?: number[];
        /**
         * Stick directions that press this action like a d-pad button, with
         * press/release hysteresis (`LIB_GAMEPAD_CONFIG.stickPress` and
         * `stickRelease`), so a menu walks with the stick.
         */
        stick?: LibGamepadStickDirection[];
    };
    /**
     * This action's auto-repeat while held: `false` for none (one event per
     * press), or its own curve. Unset, it uses `LIB_GAMEPAD_CONFIG`'s.
     */
    repeat?: false | LibGamepadRepeat;
}

/**
 * Standard gamepad button indices following the W3C Gamepad API spec.
 * Maps to a typical Xbox/PS-style controller via "standard" mapping.
 */
export const LibGamepadButton = {
    A: 0,
    B: 1,
    X: 2,
    Y: 3,
    LB: 4,
    RB: 5,
    LT: 6,
    RT: 7,
    SELECT: 8,
    START: 9,
    L3: 10,
    R3: 11,
    DPAD_UP: 12,
    DPAD_DOWN: 13,
    DPAD_LEFT: 14,
    DPAD_RIGHT: 15,
    META: 16,
} as const;
