import { Directive, input } from '@angular/core';

export type LibGameButtonVariant = 'primary' | 'secondary' | 'ghost';

/**
 * Game-style button styling for plain `<button>` and `<a>` elements.
 *
 * Applies a `lib-game-btn` host class and a `data-variant` attribute that the
 * library's component SCSS keys off. All visuals are driven by
 * `--lib-game-btn-*` CSS custom properties (with inline fallbacks), so the
 * directive itself is style-agnostic and themable per app/look.
 *
 * Composes with native `<button disabled>` / `aria-disabled="true"` semantics
 * — no extra wiring needed.
 *
 * @example
 * ```html
 * <button libGameBtn (click)="confirm()">Confirm</button>
 * <button libGameBtn variant="secondary" (click)="cancel()">Cancel</button>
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
export class LibGameButtonDirective {
    readonly variant = input<LibGameButtonVariant>('primary');
}
