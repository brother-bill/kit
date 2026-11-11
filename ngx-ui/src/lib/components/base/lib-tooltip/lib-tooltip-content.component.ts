import { ChangeDetectionStrategy, Component, ViewEncapsulation, input } from '@angular/core';

/**
 * Visual-only tooltip bubble rendered inside a CDK overlay by
 * {@link LibToolTipDirective}. Marked `aria-hidden` — the accessible
 * description is provided to screen readers via CDK's `AriaDescriber`
 * (`aria-describedby` on the host), so this element is purely presentational.
 *
 * It takes pointer events on purpose: WCAG 1.4.13 requires that the pointer
 * can move onto the bubble without it disappearing (the directive cancels its
 * hide while the pointer is over the pane).
 */
@Component({
    selector: 'lib-tooltip-content',
    standalone: true,
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `{{ text() }}`,
    styles: `
        lib-tooltip-content {
            display: inline-block;
            box-sizing: border-box;
            max-width: 16rem;
            margin: 4px;
            padding: 0.375rem 0.5rem;
            border-radius: 4px;
            background-color: var(--ui-inverse-surface, #313033);
            color: var(--ui-inverse-on-surface, #f4eff4);
            font-size: 0.75rem;
            line-height: 1rem;
            text-align: center;
            overflow-wrap: anywhere;
            box-shadow:
                0 2px 4px rgb(0 0 0 / 0.2),
                0 1px 2px rgb(0 0 0 / 0.12);
            animation: lib-tooltip-fade-in var(--ui-motion-duration-quick)
                var(--ui-motion-ease-enter);
        }

        @keyframes lib-tooltip-fade-in {
            from {
                opacity: 0;
                transform: scale(0.92);
            }
            to {
                opacity: 1;
                transform: scale(1);
            }
        }

    `,
    host: {
        'aria-hidden': 'true',
    },
})
export class LibTooltipContentComponent {
    /** Tooltip text to display. */
    text = input<string>('');
}
