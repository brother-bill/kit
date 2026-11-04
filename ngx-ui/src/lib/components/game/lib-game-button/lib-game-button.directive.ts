import { Directive, input } from '@angular/core';
import { LibButtonBaseDirective } from '../../base/lib-button/lib-button-base.directive';

export type LibGameButtonVariant = 'primary' | 'secondary' | 'ghost' | 'card';

/**
 * Game-style button styling for plain `<button>` and `<a>` elements.
 *
 * Applies a `lib-game-btn` host class and a `data-variant` attribute that the
 * library's component SCSS keys off. All visuals are driven by
 * `--lib-game-btn-*` CSS custom properties (with inline fallbacks), so the
 * directive itself is style-agnostic and themable per app/look.
 *
 * The states are the library's, so an app never re-styles them per component:
 * - **focus**: the game ring, on `:focus` (not `:focus-visible`) so a
 *   gamepad's programmatic `element.focus()` paints it exactly like Tab, and
 *   inset so a scrolling ancestor cannot clip it (`--lib-game-ring-*`, whose
 *   colour and width default to the library's `--lib-focus-ring-*`, the
 *   token set `libBtn`'s ring reads too);
 * - **selected**: bind `[attr.aria-pressed]` on a toggle or on the picked
 *   choice of a set and it draws `--lib-game-btn-*-selected`;
 * - **disabled**: native `disabled`, or `aria-disabled="true"` for a button
 *   that must stay reachable so its label can be read;
 * - **card**: `variant="card"` is a block-level choice tile for grids of
 *   selectable cards, with the same three states;
 * - `type="button"` unless the template says otherwise, so a game button
 *   inside a form never submits it by accident.
 *
 * It extends `LibButtonBaseDirective`, the base `libBtn` extends too, so the
 * two coexist: an app's `<button libBtn>` and a game panel's
 * `<button libGameBtn>` can sit on one page.
 *
 * Put `.lib-game-focus-strong` on an overlay's root for a thicker,
 * dark-framed ring over a busy game view.
 *
 * @example
 * ```html
 * <button libGameBtn (click)="confirm()">Confirm</button>
 * <button libGameBtn variant="secondary" (click)="cancel()">Cancel</button>
 * <button libGameBtn variant="card" [attr.aria-pressed]="side() === 'red'">Red</button>
 * <a libGameBtn variant="ghost" routerLink="/">Home</a>
 * ```
 */
@Directive({
    selector: 'button[libGameBtn], a[libGameBtn]',
    standalone: true,
    host: {
        class: 'lib-game-btn',
        '[attr.data-variant]': 'variant()',
    },
})
export class LibGameButtonDirective extends LibButtonBaseDirective {
    /** "button" on a `<button>`; pass `type="submit"` to submit a form. */
    protected override readonly defaultType = 'button';

    readonly variant = input<LibGameButtonVariant>('primary');
}
