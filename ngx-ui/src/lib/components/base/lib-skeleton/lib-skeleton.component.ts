import { ChangeDetectionStrategy, Component, ViewEncapsulation, computed, input } from '@angular/core';

export type LibSkeletonShape = 'line' | 'block' | 'roundel';

function toCount(value: number | string | null | undefined): number {
    const n = Math.floor(Number(value));
    return Number.isFinite(n) && n >= 1 ? n : 1;
}

/**
 * A loading placeholder: the shape of content that has not arrived yet.
 *
 * - `line`: a row of text (full width of its box unless `width` says otherwise).
 * - `block`: a card, a chart, a tile.
 * - `roundel`: an avatar or icon disc.
 *
 * `count` repeats the shape: lines and blocks stack, roundels sit in a row.
 *
 * ## Accessibility
 *
 * The host is always `aria-hidden`: grey bars are not content, and reading
 * "group, group, group" to a screen reader is worse than silence. Say
 * "loading" once, on the region that is waiting (`aria-busy="true"` on it, or
 * a visually hidden status line), not per placeholder.
 *
 * ## Motion
 *
 * The bones pulse on `--ui-motion-loops`, so reduced motion (system setting or
 * the app's own switch) stops the pulse and leaves a still placeholder; it
 * never shortens it into a flicker (WCAG 2.3.1).
 *
 * @example
 * ```html
 * <div aria-busy="true">
 *   <lib-skeleton shape="line" count="3" />
 * </div>
 * <div class="row">
 *   <lib-skeleton shape="roundel" />
 *   <lib-skeleton shape="line" />
 * </div>
 * ```
 */
@Component({
    selector: 'lib-skeleton',
    standalone: true,
    exportAs: 'libSkeleton',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        class: 'lib-skeleton',
        'aria-hidden': 'true',
        '[attr.data-shape]': 'shape()',
        '[style.--lib-skeleton-width]': 'width() ?? null',
        '[style.--lib-skeleton-height]': 'height() ?? null',
    },
    template: `
        @for (i of bones(); track i) {
            <span class="lib-skeleton__bone"></span>
        }
    `,
    styles: `
        .lib-skeleton {
            display: flex;
            flex-direction: column;
            gap: var(--lib-skeleton-gap, 0.5rem);
            min-width: 0;
            width: var(--lib-skeleton-width, 100%);
        }

        .lib-skeleton[data-shape='roundel'] {
            flex: 0 0 auto;
            flex-direction: row;
            width: auto;
        }

        .lib-skeleton__bone {
            display: block;
            background: var(--ui-surface-container-high);
            animation-name: lib-skeleton-pulse;
            animation-duration: 1.6s;
            animation-timing-function: ease-in-out;
            animation-iteration-count: var(--ui-motion-loops, infinite);
        }

        .lib-skeleton[data-shape='line'] .lib-skeleton__bone {
            width: 100%;
            height: var(--lib-skeleton-height, 0.875rem);
            border-radius: var(--radius-full, 9999px);
        }

        .lib-skeleton[data-shape='block'] .lib-skeleton__bone {
            width: 100%;
            height: var(--lib-skeleton-height, 4rem);
            border-radius: var(--radius-lg, 8px);
        }

        .lib-skeleton[data-shape='roundel'] .lib-skeleton__bone {
            flex: 0 0 auto;
            width: var(--lib-skeleton-width, var(--lib-skeleton-height, 2.25rem));
            height: var(--lib-skeleton-height, var(--lib-skeleton-width, 2.25rem));
            border-radius: 50%;
        }

        @keyframes lib-skeleton-pulse {
            0%,
            100% {
                opacity: 1;
            }
            50% {
                opacity: 0.55;
            }
        }

        /* Forced colors paints every background Canvas; an outline keeps the
           placeholder's shape visible. */
        @media (forced-colors: active) {
            .lib-skeleton__bone {
                outline: 1px solid GrayText;
            }
        }
    `,
})
export class LibSkeletonComponent {
    /** The shape of the content being waited for. */
    readonly shape = input<LibSkeletonShape>('line');

    /** How many of the shape to draw. Values below 1 draw one. */
    readonly count = input(1, { transform: toCount });

    /**
     * CSS width. For `line`/`block` it sizes the whole placeholder (default
     * `100%` of its box); for `roundel` it is the disc's diameter.
     */
    readonly width = input<string>();

    /** CSS height of each bone (line `0.875rem`, block `4rem`, roundel `2.25rem`). */
    readonly height = input<string>();

    protected readonly bones = computed(() => Array.from({ length: this.count() }, (_, i) => i));
}
