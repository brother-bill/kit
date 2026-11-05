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
    button: number;
    device: LibGamepadInputDevice;
    timestamp: number;
}

export interface LibGamepadActionMapping {
    keyboard?: string[];
    gamepad?: { buttons?: number[] };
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
