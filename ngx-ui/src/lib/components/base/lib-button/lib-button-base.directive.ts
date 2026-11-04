import { Directive, ElementRef, computed, inject, input } from '@angular/core';

/** A `<button>`'s `type` attribute. */
export type LibButtonType = 'button' | 'submit' | 'reset';

/**
 * The one base every ngx-ui button directive extends: `libBtn` (the app
 * button) and `libGameBtn` (the game button). They are different looks on the
 * same native element, so they can sit side by side on one page, and what a
 * button IS (its element, its `type`) is decided here once rather than once
 * per look.
 *
 * - `type`: an input, so a static `type="submit"` and a bound `[type]` both
 *   reach the element. Unset, a `<button>` gets the subclass's `defaultType`
 *   and any other host (an `<a libBtn>`) gets no `type` at all.
 * - **Focus**: both rings read the library's one focus-ring token set,
 *   `--lib-focus-ring-color` and `--lib-focus-ring-width` (see
 *   `lib-btn.directive.scss` and `styles/components/_game-button.scss`).
 *
 * Not for direct use: it has no selector. A new button look extends it.
 */
@Directive({
    host: {
        '[attr.type]': 'resolvedType()',
    },
})
export abstract class LibButtonBaseDirective {
    protected readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    protected readonly isButton = this.element.tagName === 'BUTTON';

    /**
     * The `type` a `<button>` gets when the template sets none. `null` leaves
     * the element's native default (`submit` inside a form).
     */
    protected abstract readonly defaultType: LibButtonType | null;

    /** The button's `type`; unset, the directive's default (see `defaultType`). */
    readonly type = input<LibButtonType | null>(null);

    protected readonly resolvedType = computed(
        () => this.type() ?? (this.isButton ? this.defaultType : null),
    );
}
