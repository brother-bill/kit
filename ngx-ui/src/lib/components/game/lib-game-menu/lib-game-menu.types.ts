export interface LibGameMenuOption<T = unknown> {
    label: string;
    description?: string;
    /** Out of reach: skipped by `selected`, and grayed. */
    disabled?: boolean;
    /**
     * Refused, for a reason the row has to be able to say: `aria-disabled`
     * and grayed like `disabled`, but `selected` still emits (with
     * `option.refused` set) so the host can answer with the reason. Use it
     * where a disabled row would hide the very thing the player needs to
     * read (a cooldown, a full bag, a foe next to you).
     */
    refused?: boolean;
    /** The row's accessible name, when it should say more than `label`. */
    ariaLabel?: string;
    value?: T;
}

export interface LibGameMenuSelectEvent<T = unknown> {
    index: number;
    option: LibGameMenuOption<T>;
}

/** Keys consumers can override for sound effects. */
export const LIB_GAME_MENU_SOUNDS = {
    navigate: 'menuSelect',
    confirm: 'menuClick',
    back: 'menuBack',
} as const;

export type LibGameMenuSoundKey = keyof typeof LIB_GAME_MENU_SOUNDS;

/**
 * Input action names registered by `LibGameMenuComponent` on
 * `LibGamepadService`. Consumers wanting to override or extend key/button
 * mappings should register against these names so the menu reacts.
 * Registering replaces the whole mapping, so keep the defaults you still
 * want (UP: `DPAD_UP`, `DPAD_LEFT` and the left stick's `left-up`; see
 * `LibGameMenuComponent`). The menu arms the confirm grace on CONFIRM and
 * BACK when it mounts and when its options are swapped.
 *
 * @example
 * ```ts
 * gamepad.registerAction(LIB_GAME_MENU_ACTIONS.UP, {
 *   keyboard: ['ArrowUp', 'w', 'k'],   // add vim-style k
 *   gamepad: {
 *     buttons: [LibGamepadButton.DPAD_UP, LibGamepadButton.LB], // add L-shoulder
 *     stick: ['left-up'],
 *   },
 * });
 * ```
 */
export const LIB_GAME_MENU_ACTIONS = {
    UP: 'libGameMenuUp',
    DOWN: 'libGameMenuDown',
    CONFIRM: 'libGameMenuConfirm',
    BACK: 'libGameMenuBack',
} as const;

export type LibGameMenuAction = (typeof LIB_GAME_MENU_ACTIONS)[keyof typeof LIB_GAME_MENU_ACTIONS];
