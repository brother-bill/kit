import { ChangeDetectionStrategy, Component, input, ViewEncapsulation } from '@angular/core';
import { LibToolTipDirective } from '../lib-tooltip/lib-tooltip.directive';

/**
 * Override indicator component - displays a small triangle on the top-right
 * corner of a cell to indicate that the value has been overridden.
 * Similar to Excel's cell annotation indicator.
 *
 * Usage:
 * ```html
 * <div class="cell-container">
 *   <lib-override-indicator
 *     [show]="hasOverride"
 *     [tooltip]="'This value has been modified'" />
 *   <span>Cell content</span>
 * </div>
 * ```
 */
@Component({
    selector: 'lib-override-indicator',
    imports: [LibToolTipDirective],
    template: `
        @if (show()) {
        <div
            class="lib-override-indicator"
            [libTooltip]="tooltip()"
            libTooltipPosition="above"
            aria-hidden="true"></div>
        }
    `,
    styles: [
        `
            .lib-override-indicator {
                position: absolute;
                /* Position at true corner of cell (top-right) */
                top: 0;
                right: 0;
                width: 0;
                height: 0;
                border-style: solid;
                border-width: 0 10px 10px 0;
                /* Use warning/amber color that's consistent across light/dark themes */
                border-color: transparent #f59e0b transparent transparent;
                pointer-events: auto;
                cursor: help;
                z-index: 1;

                &:hover {
                    /* Darken on hover for feedback */
                    border-color: transparent #d97706 transparent transparent;
                }
            }
        `,
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        class: 'lib-override-indicator-host',
        '[style.display]': 'show() ? "contents" : "none"',
    },
})
export class LibOverrideIndicatorComponent {
    /** Whether to show the indicator */
    show = input<boolean>(false);

    /** Tooltip text to display on hover */
    tooltip = input<string>('Value has been modified');
}
