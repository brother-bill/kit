import { ChangeDetectionStrategy, Component, input, ViewEncapsulation } from '@angular/core';
import { LibIconComponent } from '../lib-icon/lib-icon.component';

/**
 * Error mark for an editable cell whose last save failed — the glyph only.
 *
 * The words live on the cell's button, not here: the host cell binds its
 * `error` text to `libTooltip` (shown on hover AND keyboard focus, and
 * exposed as the button's description) and sets `aria-invalid`, so the
 * failure reaches a screen reader and a sighted keyboard user alike. This
 * component draws the icon and, through `.lib-cell-has-error` on that
 * button, an error outline — shape and words as well as colour (WCAG 1.4.1).
 *
 * Usage (inside the cell's button):
 * ```html
 * <button
 *   [class.lib-cell-has-error]="!!error()"
 *   [attr.aria-invalid]="error() ? 'true' : null"
 *   [libTooltip]="error() ?? ''">
 *   <lib-cell-error-indicator [show]="!!error()" />
 *   …
 * </button>
 * ```
 */
@Component({
    selector: 'lib-cell-error-indicator',
    imports: [LibIconComponent],
    template: `
        @if (show()) {
        <lib-icon class="lib-cell-error-indicator" name="error" aria-hidden="true" />
        }
    `,
    styles: [
        `
            .lib-cell-error-indicator {
                flex-shrink: 0;
                font-size: 1.125rem;
                margin-inline-end: 0.25rem;
                color: var(--ui-error);
            }

            /* The focus ring wins while the cell has focus; the tooltip
               carries the error then. */
            .lib-cell-has-error:not(.is-editing):not(:focus-visible) {
                outline: 2px solid var(--ui-error);
                outline-offset: -2px;
            }
        `,
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        class: 'lib-cell-error-indicator-host',
        '[style.display]': 'show() ? "contents" : "none"',
    },
})
export class LibCellErrorIndicatorComponent {
    /** Whether the cell's last save failed */
    show = input<boolean>(false);
}
