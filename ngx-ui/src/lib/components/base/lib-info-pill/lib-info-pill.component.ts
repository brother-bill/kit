import {
    ChangeDetectionStrategy,
    Component,
    input,
    ViewEncapsulation,
} from '@angular/core';

@Component({
    selector: 'lib-info-pill',
    standalone: true,
    exportAs: 'libInfoPill',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <span class="lib-info-pill" [attr.data-variant]="variant()">
            @if (showDot()) {
                <span class="lib-info-pill-dot" aria-hidden="true"></span>
            }
            <ng-content />
        </span>
    `,
    styles: [
        `
            .lib-info-pill {
                display: inline-flex;
                align-items: center;
                gap: 0.5rem;
                padding: 0.25rem 0.75rem;
                border-radius: 9999px;
                white-space: nowrap;
            }

            .lib-info-pill-dot {
                width: 0.5rem;
                height: 0.5rem;
                border-radius: 50%;
                flex-shrink: 0;
            }

            /* Success variant - uses custom success colors */
            .lib-info-pill[data-variant="success"] {
                background-color: var(--mat-sys-success-container);
                color: var(--mat-sys-on-success-container);
            }
            .lib-info-pill[data-variant="success"] .lib-info-pill-dot {
                background-color: var(--mat-sys-success);
            }

            /* Error variant - uses built-in error colors */
            .lib-info-pill[data-variant="error"] {
                background-color: var(--mat-sys-error-container);
                color: var(--mat-sys-on-error-container);
            }
            .lib-info-pill[data-variant="error"] .lib-info-pill-dot {
                background-color: var(--mat-sys-error);
            }

            /* Warn variant - uses custom warn colors */
            .lib-info-pill[data-variant="warn"] {
                background-color: var(--mat-sys-warn-container);
                color: var(--mat-sys-on-warn-container);
            }
            .lib-info-pill[data-variant="warn"] .lib-info-pill-dot {
                background-color: var(--mat-sys-warn);
            }

            /* Info variant - uses custom info colors */
            .lib-info-pill[data-variant="info"] {
                background-color: var(--mat-sys-info-container);
                color: var(--mat-sys-on-info-container);
            }
            .lib-info-pill[data-variant="info"] .lib-info-pill-dot {
                background-color: var(--mat-sys-info);
            }

            /* Neutral variant - uses surface containers */
            .lib-info-pill[data-variant="neutral"] {
                background-color: var(--mat-sys-surface-container-high);
                color: var(--mat-sys-on-surface);
            }
            .lib-info-pill[data-variant="neutral"] .lib-info-pill-dot {
                background-color: var(--mat-sys-on-surface-variant);
            }

            /* Primary variant - uses primary colors */
            .lib-info-pill[data-variant="primary"] {
                background-color: var(--mat-sys-primary-container);
                color: var(--mat-sys-on-primary-container);
            }
            .lib-info-pill[data-variant="primary"] .lib-info-pill-dot {
                background-color: var(--mat-sys-primary);
            }

            /* Tertiary variant - uses tertiary colors */
            .lib-info-pill[data-variant="tertiary"] {
                background-color: var(--mat-sys-tertiary-container);
                color: var(--mat-sys-on-tertiary-container);
            }
            .lib-info-pill[data-variant="tertiary"] .lib-info-pill-dot {
                background-color: var(--mat-sys-tertiary);
            }
        `,
    ],
})
export class LibInfoPillComponent {
    /** Semantic variant of the pill */
    variant = input<
        'success' | 'error' | 'warn' | 'info' | 'neutral' | 'primary' | 'tertiary'
    >('neutral');

    /** Whether to show a colored dot indicator */
    showDot = input<boolean>(false);
}
