import {
    ChangeDetectionStrategy,
    Component,
    ViewEncapsulation,
    input,
    numberAttribute,
} from '@angular/core';

/**
 * Indeterminate circular progress spinner. Pure CSS, sized by `diameter` /
 * `strokeWidth`, coloured by `currentColor` so it inherits the surrounding text
 * colour (ideal inside buttons). For a linear indicator use
 * {@link LibProgressBarComponent} instead.
 */
@Component({
    selector: 'lib-spinner',
    standalone: true,
    exportAs: 'libSpinner',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <span
            class="lib-spinner__circle"
            [style.width.px]="diameter()"
            [style.height.px]="diameter()"
            [style.borderWidth.px]="strokeWidth()"></span>
    `,
    styles: `
        lib-spinner {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            line-height: 0;
        }

        .lib-spinner__circle {
            box-sizing: border-box;
            display: block;
            border-radius: 50%;
            border-style: solid;
            border-color: color-mix(in srgb, currentColor 25%, transparent);
            border-top-color: currentColor;
            /* Deliberately not --ui-motion-loops: stopping this ring would
               say "stalled", not "busy". --ui-motion-loop-slowdown halves the
               sweep under reduced motion instead — see styles/_motion.scss. */
            animation: lib-spinner-rotate calc(0.8s * var(--ui-motion-loop-slowdown, 1))
                linear infinite;
        }

        @keyframes lib-spinner-rotate {
            to {
                transform: rotate(360deg);
            }
        }
    `,
    host: {
        role: 'progressbar',
        'aria-busy': 'true',
        '[attr.aria-label]': 'label() || null',
    },
})
export class LibSpinnerComponent {
    /** Outer diameter of the spinner in pixels. */
    diameter = input(24, { transform: numberAttribute });

    /** Width of the spinner ring stroke in pixels. */
    strokeWidth = input(3, { transform: numberAttribute });

    /** Accessible label (e.g. "Loading"). Omitted when empty. */
    label = input<string>('');
}
