import {
    ChangeDetectionStrategy,
    Component,
    ViewEncapsulation,
    booleanAttribute,
    input,
} from '@angular/core';
import { LibIconComponent } from '../lib-icon/lib-icon.component';
import type { LibDatepickerComponent } from './lib-datepicker.component';

/**
 * Calendar-icon button that opens its associated {@link LibDatepickerComponent}.
 * Place in a form-field suffix slot:
 *
 * @example
 * ```html
 * <lib-datepicker-toggle libSuffix [for]="picker" />
 * ```
 */
@Component({
    selector: 'lib-datepicker-toggle',
    standalone: true,
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [LibIconComponent],
    template: `
        <button
            type="button"
            class="lib-datepicker-toggle__btn"
            [attr.aria-label]="ariaLabel()"
            [disabled]="disabled()"
            (click)="open($event)">
            <lib-icon name="event" />
        </button>
    `,
    styles: [
        `
            .lib-datepicker-toggle__btn {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                /* Hit target: px floor (WCAG 2.2 SC 2.5.8), rem growth with --lib-ui-scale. */
                width: max(40px, 2.5rem);
                height: max(40px, 2.5rem);
                border: none;
                border-radius: 50%;
                background: transparent;
                color: var(--ui-on-surface-variant);
                cursor: pointer;

                &:hover:not(:disabled) {
                    background: var(--ui-surface-container-high);
                }
                &:focus-visible {
                    outline: 2px solid var(--ui-primary);
                    outline-offset: 2px;
                }
                &:disabled {
                    opacity: 0.38;
                    cursor: default;
                }
            }
        `,
    ],
    host: { class: 'lib-datepicker-toggle' },
})
export class LibDatepickerToggleComponent {
    /** The datepicker this toggle opens (from `[for]="picker"`). */
    // eslint-disable-next-line @angular-eslint/no-input-rename -- established public binding name
    readonly datepicker = input<LibDatepickerComponent | null>(null, { alias: 'for' });
    readonly disabled = input(false, { transform: booleanAttribute });
    readonly ariaLabel = input<string>('Open calendar');

    protected open(event: Event): void {
        event.stopPropagation();
        this.datepicker()?.open();
    }
}
