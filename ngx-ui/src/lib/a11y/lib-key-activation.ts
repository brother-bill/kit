/**
 * The keyboard activation rule of the WAI-ARIA button pattern, as a native
 * `<button>` applies it (WCAG 2.1.1 Keyboard):
 *
 * - **Enter** activates on keydown;
 * - **Space** activates on keyup, and only when its keydown landed on the
 *   same control (a Space pressed elsewhere and let go here is not a press,
 *   and focus leaving between the two cancels it);
 * - **never on auto-repeat**: a held key presses once;
 * - **never with Ctrl, Alt or Meta** held, which make it a shortcut.
 *
 * A native button already does all of this, as long as nothing cancels the
 * keydown: `preventDefault()` on a Space keydown stops the browser's keyup
 * click, which is how a menu built on @angular/aria's Listbox came to answer
 * Enter and not Space (its typeahead cancelled every Space). So the rule for
 * a `<button>` is to leave its keys alone, and this class is for the
 * controls the browser does not activate for you: an element given a button
 * role (`libInteractive`), or a menu whose cursor is a value rather than DOM
 * focus, whose host answers the keys for it.
 *
 * DOM-free: feed it the control's keydown, keyup and blur.
 */
export class LibKeyActivation {
    /** A Space whose keydown this control accepted, still down. */
    private spaceArmed = false;

    /**
     * An activating keydown. True = activate now (Enter). A Space arms the
     * keyup; the caller still cancels its default, which on a non-button is
     * a page scroll.
     */
    keydown(event: Pick<KeyboardEvent, 'key' | 'repeat' | 'ctrlKey' | 'altKey' | 'metaKey'>): boolean {
        if (!isActivationKey(event) || event.repeat) return false;
        if (event.key === 'Enter') return true;
        this.spaceArmed = true;
        return false;
    }

    /** An activating keyup. True = activate now (a Space this control saw go down). */
    keyup(event: Pick<KeyboardEvent, 'key'>): boolean {
        if (event.key !== ' ') return false;
        const armed = this.spaceArmed;
        this.spaceArmed = false;
        return armed;
    }

    /** Focus left the control: a Space still down is no longer a press. */
    cancel(): void {
        this.spaceArmed = false;
    }
}

/** Enter or Space without Ctrl, Alt or Meta: a key that activates a button. */
export function isActivationKey(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'altKey' | 'metaKey'>): boolean {
    if (event.ctrlKey || event.altKey || event.metaKey) return false;
    return event.key === 'Enter' || event.key === ' ';
}

/**
 * Press Enter or Space on `element` the way a browser does, for a test
 * environment that has no activation behavior of its own (jsdom fires the
 * events and nothing else).
 *
 * Dispatches the keydown and, for Space, the keyup, then clicks `element`
 * only where Chromium would: Enter on a button or a link when its keydown was
 * not cancelled; Space on a button, checkbox or radio when neither its keydown
 * nor its keyup was. A control that answers the keys itself (`libInteractive`,
 * a menu's own handler) does so from those events, so one call proves either
 * kind.
 *
 * Returns whether the browser's own click was fired.
 */
export function pressActivationKey(element: HTMLElement, key: 'Enter' | ' '): boolean {
    const init: KeyboardEventInit = { key, code: key === ' ' ? 'Space' : 'Enter', bubbles: true, cancelable: true };
    const down = new KeyboardEvent('keydown', init);
    element.dispatchEvent(down);
    let clicks: boolean;
    if (key === 'Enter') {
        clicks = !down.defaultPrevented && nativelyActivates(element, key);
    } else {
        const up = new KeyboardEvent('keyup', init);
        element.dispatchEvent(up);
        clicks = !down.defaultPrevented && !up.defaultPrevented && nativelyActivates(element, key);
    }
    if (clicks) element.click();
    return clicks;
}

const ENTER_INPUTS: ReadonlySet<string> = new Set(['button', 'submit', 'reset']);
const SPACE_INPUTS: ReadonlySet<string> = new Set(['button', 'submit', 'reset', 'checkbox', 'radio']);

/** Does the browser click this element for this key by itself? */
function nativelyActivates(element: HTMLElement, key: 'Enter' | ' '): boolean {
    if (element instanceof HTMLButtonElement) return !element.disabled;
    if (element instanceof HTMLInputElement) {
        return !element.disabled && (key === 'Enter' ? ENTER_INPUTS : SPACE_INPUTS).has(element.type);
    }
    return key === 'Enter' && element instanceof HTMLAnchorElement && element.hasAttribute('href');
}
