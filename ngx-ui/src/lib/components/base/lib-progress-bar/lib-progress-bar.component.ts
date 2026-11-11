import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    input,
    ViewEncapsulation,
} from '@angular/core';
import { LibMotionService } from '../../../services/motion/lib-motion.service';

export type ProgressBarMode = 'determinate' | 'indeterminate' | 'buffer' | 'query';
export type ProgressBarColor = 'primary' | 'accent' | 'warn';
export type ProgressBarOrientation = 'horizontal' | 'vertical';

/**
 * Framework-neutral linear progress indicator. Pure CSS + ARIA `progressbar`
 * role — no Angular Material dependency. Colors come from the `--ui-*` token
 * layer.
 *
 * Modes mirror the previous Material-backed API:
 * - `determinate` / `buffer` expose `value` (and `bufferValue`) and announce
 *   `aria-valuenow`.
 * - `indeterminate` / `query` animate continuously and omit `aria-valuenow`.
 *
 * `orientation="vertical"` fills from the bottom up (a gauge beside a game
 * column, say): the host is 4px wide and takes its container's height, and
 * the fill's height carries the value instead of its width.
 */
@Component({
    selector: 'lib-progress-bar',
    standalone: true,
    exportAs: 'libProgressBar',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @if (mode() === 'buffer') {
            <div
                class="lib-progress-bar__buffer"
                [style.width.%]="vertical() ? null : bufferValue()"
                [style.height.%]="vertical() ? bufferValue() : null"></div>
        }
        <div
            class="lib-progress-bar__fill"
            [style.width.%]="vertical() ? null : fillWidth()"
            [style.height.%]="vertical() ? fillWidth() : null"></div>
    `,
    styles: `
        lib-progress-bar {
            --lib-pb-color: var(--ui-primary);
            --lib-pb-track: color-mix(in srgb, var(--lib-pb-color) 24%, transparent);
            display: block;
            position: relative;
            width: 100%;
            /* The track thickness is max(<px>, <px/16 rem>) (styles/_tokens.scss):
               it grows with --lib-ui-scale and never thins below today's 4px
               in material's 87.5% root. The radius is half of it so the ends
               stay round. */
            height: max(4px, 0.25rem);
            overflow: hidden;
            background-color: var(--lib-pb-track);
            border-radius: max(2px, 0.125rem);
        }

        lib-progress-bar.lib-progress-bar--accent {
            --lib-pb-color: var(--ui-tertiary);
        }

        lib-progress-bar.lib-progress-bar--warn {
            --lib-pb-color: var(--ui-error);
        }

        .lib-progress-bar__fill,
        .lib-progress-bar__buffer {
            position: absolute;
            inset: 0 auto 0 0;
            height: 100%;
            background-color: var(--lib-pb-color);
        }

        .lib-progress-bar__buffer {
            background-color: color-mix(in srgb, var(--lib-pb-color) 40%, transparent);
        }

        .lib-progress-bar--determinate .lib-progress-bar__fill,
        .lib-progress-bar--buffer .lib-progress-bar__fill {
            transition: width var(--ui-motion-move);
        }

        lib-progress-bar.lib-progress-bar--vertical {
            width: max(4px, 0.25rem);
            height: 100%;
        }

        .lib-progress-bar--vertical .lib-progress-bar__fill,
        .lib-progress-bar--vertical .lib-progress-bar__buffer {
            inset: auto 0 0 0;
            width: 100%;
        }

        .lib-progress-bar--vertical.lib-progress-bar--determinate .lib-progress-bar__fill,
        .lib-progress-bar--vertical.lib-progress-bar--buffer .lib-progress-bar__fill {
            transition-property: height;
        }

        /* Indeterminate / query: a segment sweeps across the track. */
        .lib-progress-bar--indeterminate .lib-progress-bar__fill,
        .lib-progress-bar--query .lib-progress-bar__fill {
            width: 100%;
            transform-origin: left center;
            /* A loop that means "busy", so a subtree opt-out the service
               cannot see slows it (--ui-motion-loop-slowdown) rather than
               freezing it at 40%; the OS setting and the app switch replace it
               with the still rendering below. */
            animation: lib-progress-bar-indeterminate
                calc(2s * var(--ui-motion-loop-slowdown, 1)) cubic-bezier(0.65, 0.815, 0.735, 0.395)
                infinite;
        }

        .lib-progress-bar--vertical.lib-progress-bar--indeterminate .lib-progress-bar__fill,
        .lib-progress-bar--vertical.lib-progress-bar--query .lib-progress-bar__fill {
            height: 100%;
            transform-origin: center bottom;
            animation-name: lib-progress-bar-indeterminate-vertical;
        }

        /* 'query' is just the indeterminate sweep running in the opposite direction. */
        .lib-progress-bar--query .lib-progress-bar__fill {
            animation-direction: reverse;
        }

        @keyframes lib-progress-bar-indeterminate {
            0% {
                transform: translateX(-100%) scaleX(0.4);
            }
            50% {
                transform: translateX(20%) scaleX(0.6);
            }
            100% {
                transform: translateX(110%) scaleX(0.4);
            }
        }

        @keyframes lib-progress-bar-indeterminate-vertical {
            0% {
                transform: translateY(100%) scaleY(0.4);
            }
            50% {
                transform: translateY(-20%) scaleY(0.6);
            }
            100% {
                transform: translateY(-110%) scaleY(0.4);
            }
        }

        /* Reduced motion here is not "the same thing, slower": the sweep is
           replaced by a different rendering — full width, dimmed — because a
           frozen sweep at 40% width would read as "stuck at 40%", which is a
           lie about progress. That is a state change, and a token can only
           carry a value, so it is a host class driven by LibMotionService:
           the OS setting and the app's switch (LibMotionService.disabled)
           both reach it, where a media query reached only the OS. */
        .lib-progress-bar--still.lib-progress-bar--indeterminate .lib-progress-bar__fill,
        .lib-progress-bar--still.lib-progress-bar--query .lib-progress-bar__fill {
            animation: none;
            transform: none;
            width: 100%;
            height: 100%;
            opacity: 0.6;
        }
    `,
    host: {
        role: 'progressbar',
        'aria-valuemin': '0',
        'aria-valuemax': '100',
        '[class.lib-progress-bar--determinate]': "mode() === 'determinate'",
        '[class.lib-progress-bar--indeterminate]': "mode() === 'indeterminate'",
        '[class.lib-progress-bar--buffer]': "mode() === 'buffer'",
        '[class.lib-progress-bar--query]': "mode() === 'query'",
        '[class.lib-progress-bar--accent]': "color() === 'accent'",
        '[class.lib-progress-bar--warn]': "color() === 'warn'",
        '[class.lib-progress-bar--vertical]': 'vertical()',
        '[class.lib-progress-bar--still]': '!motion.enabled()',
        '[class]': 'customClass()',
        '[attr.aria-valuenow]': 'valueNow()',
        '[attr.aria-label]': 'ariaLabel() || null',
        '[attr.aria-labelledby]': 'ariaLabelledby() || null',
        '[attr.aria-valuetext]': 'ariaValueText() || null',
    },
})
export class LibProgressBarComponent {
    protected readonly motion = inject(LibMotionService);

    /**
     * Mode of the progress bar.
     * @default 'indeterminate'
     */
    mode = input<ProgressBarMode>('indeterminate');

    /**
     * Value of the progress bar. Defaults to zero. Mirrored to aria-valuenow.
     */
    value = input<number>(0);

    /**
     * Buffer value of the progress bar. Defaults to zero.
     */
    bufferValue = input<number>(0);

    /**
     * Theme color palette for the component.
     * @default 'primary'
     */
    color = input<ProgressBarColor>('primary');

    /**
     * Which way the bar fills: left to right, or bottom to top.
     * @default 'horizontal'
     */
    orientation = input<ProgressBarOrientation>('horizontal');

    /**
     * Custom CSS class to apply to the progress bar host.
     */
    customClass = input<string>('');

    /**
     * Accessible name for the progress bar (e.g. "Loading transactions").
     * Required for screen readers to know what the progress represents.
     */
    ariaLabel = input<string>('');

    /**
     * ID of an element that labels this progress bar. Use instead of ariaLabel when
     * a visible label exists elsewhere on the page.
     */
    ariaLabelledby = input<string>('');

    /**
     * Custom textual representation of the value (e.g. "42 of 100 records imported").
     * Announced by screen readers in place of the raw percentage. Useful when the
     * percentage alone is meaningless without context.
     */
    ariaValueText = input<string>('');

    protected readonly vertical = computed(() => this.orientation() === 'vertical');

    /** Length (width, or height when vertical) of the primary fill for determinate/buffer modes. */
    protected readonly fillWidth = computed(() =>
        this.mode() === 'determinate' || this.mode() === 'buffer' ? this.value() : 100,
    );

    /** aria-valuenow is only meaningful for the value-bearing modes. */
    protected readonly valueNow = computed(() =>
        this.mode() === 'determinate' || this.mode() === 'buffer' ? this.value() : null,
    );
}
