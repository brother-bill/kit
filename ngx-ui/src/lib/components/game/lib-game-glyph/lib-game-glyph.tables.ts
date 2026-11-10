import type { LibGamepadDeviceFamily } from '../../../services/gamepad/lib-gamepad.types';
import { LibGamepadButton } from '../../../services/gamepad/lib-gamepad.types';

/** Which face-button slot, for a `generic` pad's diamond (W3C standard mapping 0–3). */
export type LibGameGlyphPosition = 'south' | 'east' | 'west' | 'north';

/** What a glyph is drawn as: a keycap, a round face button, a shoulder pill, a d-pad arrow or a system button. */
export type LibGameGlyphKind = 'key' | 'face' | 'shoulder' | 'dpad' | 'system';

/**
 * One glyph: what it shows and what it is called.
 *
 * `name` is the built-in English accessible name; `nameKey` (with
 * `nameParams`) is the ngx-translate key an app can translate it with.
 */
export interface LibGameGlyph {
    kind: LibGameGlyphKind;
    /** The visible text; empty for a `generic` face button, drawn as a diamond of four dots instead. */
    label: string;
    name: string;
    nameKey: string;
    nameParams?: Record<string, string>;
    /** Set on a `generic` face button: which of the four dots is filled. */
    position?: LibGameGlyphPosition;
}

const KEY_PREFIX = 'lib_game_glyph.';

function glyph(kind: LibGameGlyphKind, label: string, key: string, name: string): LibGameGlyph {
    return { kind, label, name, nameKey: KEY_PREFIX + key };
}

const B = LibGamepadButton;

/** The d-pad reads the same on every pad. */
const DPAD: Record<number, LibGameGlyph> = {
    [B.DPAD_UP]: glyph('dpad', '↑', 'dpad_up', 'D-pad up'),
    [B.DPAD_DOWN]: glyph('dpad', '↓', 'dpad_down', 'D-pad down'),
    [B.DPAD_LEFT]: glyph('dpad', '←', 'dpad_left', 'D-pad left'),
    [B.DPAD_RIGHT]: glyph('dpad', '→', 'dpad_right', 'D-pad right'),
};

/**
 * Each family's printed labels, by W3C standard-mapping index. The index is
 * the button's POSITION, so a Nintendo pad's bottom face button (index 0) is
 * its B, where an Xbox pad prints A.
 */
const PAD_GLYPHS: Record<LibGamepadDeviceFamily, Partial<Record<number, LibGameGlyph>>> = {
    xbox: {
        [B.A]: glyph('face', 'A', 'button_a', 'A button'),
        [B.B]: glyph('face', 'B', 'button_b', 'B button'),
        [B.X]: glyph('face', 'X', 'button_x', 'X button'),
        [B.Y]: glyph('face', 'Y', 'button_y', 'Y button'),
        [B.LB]: glyph('shoulder', 'LB', 'left_bumper', 'Left bumper'),
        [B.RB]: glyph('shoulder', 'RB', 'right_bumper', 'Right bumper'),
        [B.LT]: glyph('shoulder', 'LT', 'left_trigger', 'Left trigger'),
        [B.RT]: glyph('shoulder', 'RT', 'right_trigger', 'Right trigger'),
        [B.SELECT]: glyph('system', 'View', 'view', 'View button'),
        [B.START]: glyph('system', 'Menu', 'menu', 'Menu button'),
        [B.L3]: glyph('shoulder', 'LS', 'left_stick', 'Left stick button'),
        [B.R3]: glyph('shoulder', 'RS', 'right_stick', 'Right stick button'),
        [B.META]: glyph('system', 'Xbox', 'xbox', 'Xbox button'),
        ...DPAD,
    },
    playstation: {
        [B.A]: glyph('face', '✕', 'cross', 'Cross button'),
        [B.B]: glyph('face', '○', 'circle', 'Circle button'),
        [B.X]: glyph('face', '□', 'square', 'Square button'),
        [B.Y]: glyph('face', '△', 'triangle', 'Triangle button'),
        [B.LB]: glyph('shoulder', 'L1', 'l1', 'L1 button'),
        [B.RB]: glyph('shoulder', 'R1', 'r1', 'R1 button'),
        [B.LT]: glyph('shoulder', 'L2', 'l2', 'L2 button'),
        [B.RT]: glyph('shoulder', 'R2', 'r2', 'R2 button'),
        [B.SELECT]: glyph('system', 'Create', 'create', 'Create button'),
        [B.START]: glyph('system', 'Options', 'options', 'Options button'),
        [B.L3]: glyph('shoulder', 'L3', 'l3', 'L3 button'),
        [B.R3]: glyph('shoulder', 'R3', 'r3', 'R3 button'),
        [B.META]: glyph('system', 'PS', 'ps', 'PS button'),
        ...DPAD,
    },
    nintendo: {
        [B.A]: glyph('face', 'B', 'button_b', 'B button'),
        [B.B]: glyph('face', 'A', 'button_a', 'A button'),
        [B.X]: glyph('face', 'Y', 'button_y', 'Y button'),
        [B.Y]: glyph('face', 'X', 'button_x', 'X button'),
        [B.LB]: glyph('shoulder', 'L', 'button_l', 'L button'),
        [B.RB]: glyph('shoulder', 'R', 'button_r', 'R button'),
        [B.LT]: glyph('shoulder', 'ZL', 'zl', 'ZL button'),
        [B.RT]: glyph('shoulder', 'ZR', 'zr', 'ZR button'),
        [B.SELECT]: glyph('system', '−', 'minus', 'Minus button'),
        [B.START]: glyph('system', '+', 'plus', 'Plus button'),
        [B.L3]: glyph('shoulder', 'LS', 'left_stick', 'Left stick button'),
        [B.R3]: glyph('shoulder', 'RS', 'right_stick', 'Right stick button'),
        [B.META]: glyph('system', 'Home', 'home', 'Home button'),
        ...DPAD,
    },
    // A pad of unknown make prints anything, or nothing, on its face
    // buttons: name them by where they sit, the way Steam Input does.
    generic: {
        [B.A]: { ...glyph('face', '', 'face_south', 'Bottom face button'), position: 'south' },
        [B.B]: { ...glyph('face', '', 'face_east', 'Right face button'), position: 'east' },
        [B.X]: { ...glyph('face', '', 'face_west', 'Left face button'), position: 'west' },
        [B.Y]: { ...glyph('face', '', 'face_north', 'Top face button'), position: 'north' },
        [B.LB]: glyph('shoulder', 'L1', 'l1', 'L1 button'),
        [B.RB]: glyph('shoulder', 'R1', 'r1', 'R1 button'),
        [B.LT]: glyph('shoulder', 'L2', 'l2', 'L2 button'),
        [B.RT]: glyph('shoulder', 'R2', 'r2', 'R2 button'),
        [B.SELECT]: glyph('system', 'Select', 'select', 'Select button'),
        [B.START]: glyph('system', 'Start', 'start', 'Start button'),
        [B.L3]: glyph('shoulder', 'L3', 'l3', 'L3 button'),
        [B.R3]: glyph('shoulder', 'R3', 'r3', 'R3 button'),
        [B.META]: glyph('system', 'Home', 'home', 'Home button'),
        ...DPAD,
    },
};

const ENTER = glyph('key', 'Enter', 'key_enter', 'Enter key');
const ESCAPE = glyph('key', 'Esc', 'key_escape', 'Escape key');
const SPACE = glyph('key', 'Space', 'key_space', 'Space key');

/**
 * Named keys, by the lower-cased `KeyboardEvent.key` `LibGamepadService`
 * stores a binding under (`esc` and `spacebar` are old browsers'
 * spellings; `space` is how an app's own key tokens spell it, pmd-online's
 * among them). Anything else is shown upper-cased and named "<label> key".
 */
const KEY_GLYPHS: Partial<Record<string, LibGameGlyph>> = {
    enter: ENTER,
    escape: ESCAPE,
    esc: ESCAPE,
    ' ': SPACE,
    space: SPACE,
    spacebar: SPACE,
    tab: glyph('key', 'Tab', 'key_tab', 'Tab key'),
    backspace: glyph('key', 'Backspace', 'key_backspace', 'Backspace key'),
    delete: glyph('key', 'Del', 'key_delete', 'Delete key'),
    insert: glyph('key', 'Ins', 'key_insert', 'Insert key'),
    arrowup: glyph('key', '↑', 'key_arrow_up', 'Up arrow key'),
    arrowdown: glyph('key', '↓', 'key_arrow_down', 'Down arrow key'),
    arrowleft: glyph('key', '←', 'key_arrow_left', 'Left arrow key'),
    arrowright: glyph('key', '→', 'key_arrow_right', 'Right arrow key'),
    pageup: glyph('key', 'PgUp', 'key_page_up', 'Page Up key'),
    pagedown: glyph('key', 'PgDn', 'key_page_down', 'Page Down key'),
    home: glyph('key', 'Home', 'key_home', 'Home key'),
    end: glyph('key', 'End', 'key_end', 'End key'),
    shift: glyph('key', 'Shift', 'key_shift', 'Shift key'),
    control: glyph('key', 'Ctrl', 'key_control', 'Control key'),
    alt: glyph('key', 'Alt', 'key_alt', 'Alt key'),
};

/**
 * The glyph for a pad button (a W3C standard-mapping index, see
 * `LibGamepadButton`) on a family of pad. An index past the standard 17
 * shows its 1-based number.
 *
 * Exported for what cannot host a component (a canvas prompt): `label` is
 * the text to draw, `name` what to say.
 */
export function libGameGlyphForButton(button: number, family: LibGamepadDeviceFamily): LibGameGlyph {
    const known = PAD_GLYPHS[family][button];
    if (known) return known;
    const number = String(button + 1);
    return { kind: 'face', label: `#${number}`, name: `Button ${number}`, nameKey: `${KEY_PREFIX}button_n`, nameParams: { number } };
}

/** Modifier prefixes a key token may carry (`ctrl+z`, `shift+1`), in the order they are shown. */
const MODIFIER_LABELS: Readonly<Partial<Record<string, string>>> = {
    ctrl: 'Ctrl',
    control: 'Ctrl',
    meta: 'Meta',
    alt: 'Alt',
    shift: 'Shift',
};

/**
 * Which face-button slot a pad button is (W3C standard mapping 0–3), or
 * null for any other button. The slot, not the print: index 0 is the
 * bottom button on every pad, whatever its family calls it, so an app
 * can colour it by position (`data-face` on `<lib-game-glyph>`).
 */
export function libGameGlyphFace(button: number): LibGameGlyphPosition | null {
    switch (button) {
        case B.A:
            return 'south';
        case B.B:
            return 'east';
        case B.X:
            return 'west';
        case B.Y:
            return 'north';
        default:
            return null;
    }
}

/**
 * The glyph for a keyboard key, as `LibGamepadService` stores it
 * (`KeyboardEvent.key`, lower-cased). A token with modifier prefixes
 * (`shift+p`, `ctrl+alt+delete`: an app's own chord notation) is one
 * keycap reading "Shift+P".
 */
export function libGameGlyphForKey(key: string): LibGameGlyph {
    const chord = splitChord(key);
    if (chord) {
        const base = singleKeyGlyph(chord.base);
        const label = [...chord.modifiers, base.label].join('+');
        return { kind: 'key', label, name: `${label} key`, nameKey: `${KEY_PREFIX}key`, nameParams: { key: label } };
    }
    return singleKeyGlyph(key);
}

function singleKeyGlyph(key: string): LibGameGlyph {
    const known = KEY_GLYPHS[key.toLowerCase()];
    if (known) return known;
    const label = key.length === 1 ? key.toUpperCase() : key.charAt(0).toUpperCase() + key.slice(1);
    return { kind: 'key', label, name: `${label} key`, nameKey: `${KEY_PREFIX}key`, nameParams: { key: label } };
}

/**
 * `shift+p` → Shift and `p`. Null for a plain key, `+` itself included,
 * and for anything whose prefixes are not all modifiers (so a key whose
 * own name holds a `+` is left alone).
 */
function splitChord(key: string): { modifiers: string[]; base: string } | null {
    if (key.length < 2 || !key.includes('+')) return null;
    const parts = key.split('+');
    const n = parts.length;
    // `shift++`: the base is the plus key, which splits into two empty parts.
    const plusKey = n >= 3 && parts[n - 1] === '' && parts[n - 2] === '';
    const base = plusKey ? '+' : parts[n - 1];
    const prefixes = parts.slice(0, plusKey ? -2 : -1);
    if (!base || prefixes.length === 0) return null;
    const modifiers: string[] = [];
    for (const prefix of prefixes) {
        const label = MODIFIER_LABELS[prefix.toLowerCase()];
        if (label === undefined) return null;
        modifiers.push(label);
    }
    return { modifiers, base };
}
