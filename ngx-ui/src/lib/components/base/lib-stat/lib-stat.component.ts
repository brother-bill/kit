import { ChangeDetectionStrategy, Component, ViewEncapsulation, computed, input } from '@angular/core';
import { LibIconComponent } from '../lib-icon/lib-icon.component';

/** Which way a figure moved. `flat` is a statement ("measured, unchanged"), not an absence. */
export type LibStatDirection = 'up' | 'down' | 'flat';

/**
 * A single labelled figure: label, value, optional unit, optional delta.
 *
 * The console renders dozens of these as ad-hoc markup, which is why every one
 * is slightly different. This is the one shape for all of them.
 *
 * ## Two voices
 *
 * The VALUE is machine output and renders in the display face; the LABEL is a
 * person speaking and renders in the UI face. Both come from the theme tokens,
 * so an app that points its display face at a mono (the instrument voice) gets
 * mono figures here without this component knowing. The value carries
 * `font-variant-numeric: tabular-nums` so a live figure does not reflow its
 * row as it ticks.
 *
 * ## The delta has a direction, not a mood
 *
 * Direction is carried by a `lib-icon` trend arrow plus a text sign — never by
 * colour alone (WCAG 1.4.1) — and the delta stays in the neutral ink, because
 * this component cannot know whether up is good: spend up is bad, uptime up is
 * good. A consumer that does know may colour it via `[data-direction]`.
 *
 * ## Text scaling is part of the contract
 *
 * No fixed width and no fixed height: it sits in a 390px phone column and in a
 * desk-width row, sizes come from `rem`-based tokens, the reading wraps rather
 * than clips, and the icon is sized in `em` so it tracks its own line.
 *
 * @example
 * ```html
 * <lib-stat label="Spend today" value="$21.73" [delta]="8.28" />
 * <lib-stat label="Queue depth" [value]="4" [delta]="-2" />
 * <lib-stat label="Disk" [value]="412" unit="GB" />
 * ```
 */
@Component({
    selector: 'lib-stat',
    standalone: true,
    exportAs: 'libStat',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [LibIconComponent],
    template: `
        <span class="lib-stat__label">{{ label() }}</span>
        <span class="lib-stat__reading">
            <span class="lib-stat__value">{{ value() }}</span>
            @if (unit()) {
                <span class="lib-stat__unit">{{ unit() }}</span>
            }
            @if (direction(); as dir) {
                <span class="lib-stat__delta" [attr.data-direction]="dir">
                    @if (dir !== 'flat') {
                        <lib-icon
                            class="lib-stat__delta-icon"
                            [name]="dir === 'up' ? 'trending_up' : 'trending_down'" />
                    }
                    <span aria-hidden="true">{{ deltaText() }}</span>
                    <span class="lib-stat__sr">{{ deltaSpoken() }}</span>
                </span>
            }
        </span>
    `,
    styles: `
        lib-stat {
            /* No fixed inline-size or block-size: the phone column and the
               desk row decide, and enlarged text must be able to grow it. */
            display: inline-flex;
            flex-direction: column;
            gap: 0.125rem;
        }

        .lib-stat__label {
            font: var(--ui-label-medium);
            letter-spacing: var(--ui-label-medium-tracking);
            color: var(--ui-on-surface-variant);
        }

        .lib-stat__reading {
            display: flex;
            align-items: baseline;
            column-gap: 0.5rem;
            row-gap: 0.125rem;
            /* Wrap instead of clip when the reader enlarges their text. */
            flex-wrap: wrap;
        }

        .lib-stat__value {
            font-family: var(--ui-font-family-display);
            font-size: var(--lib-stat-value-size, var(--ui-headline-small-size));
            font-weight: var(--ui-headline-small-weight);
            /* Unitless so a consumer overriding --lib-stat-value-size does not
               inherit a line-height tuned for another size. */
            line-height: 1.25;
            letter-spacing: var(--ui-headline-small-tracking);
            font-variant-numeric: tabular-nums;
            color: var(--ui-on-surface);
        }

        .lib-stat__unit {
            font-family: var(--ui-font-family-display);
            font-size: var(--ui-title-small-size);
            font-weight: var(--ui-title-small-weight);
            color: var(--ui-on-surface-variant);
        }

        .lib-stat__delta {
            display: inline-flex;
            align-items: center;
            gap: 0.25em;
            font: var(--ui-label-medium);
            letter-spacing: var(--ui-label-medium-tracking);
            font-variant-numeric: tabular-nums;
            color: var(--ui-on-surface-variant);
        }

        lib-icon.lib-stat__delta-icon {
            font-size: 1em;
        }

        .lib-stat__sr {
            position: absolute;
            width: 1px;
            height: 1px;
            padding: 0;
            overflow: hidden;
            clip: rect(0, 0, 0, 0);
            white-space: nowrap;
            border: 0;
        }
    `,
})
export class LibStatComponent {
    /** What the figure measures. Required — an unlabelled number is decoration. */
    readonly label = input.required<string>();

    /**
     * The figure. Accepts a string so the consumer keeps control of formatting
     * — "$21.73" and "1,204" are the consumer's locale and currency decisions,
     * not this component's.
     */
    readonly value = input.required<string | number>();

    /** Rendered after the value, e.g. `GB`, `runs`, `ms`. */
    readonly unit = input('');

    /**
     * Signed change since the previous reading. Direction is derived from the
     * sign; `0` renders as "±0" and is spoken as "no change". `null` (the
     * default) renders no delta at all — "unmeasured" and "unchanged" are
     * different claims.
     */
    readonly delta = input<number | null, number | string | null | undefined>(null, {
        transform: v => {
            if (v === null || v === undefined || v === '') return null;
            const n = typeof v === 'number' ? v : Number(v);
            return Number.isFinite(n) ? n : null;
        },
    });

    protected readonly direction = computed<LibStatDirection | null>(() => {
        const d = this.delta();
        if (d === null) return null;
        if (d > 0) return 'up';
        if (d < 0) return 'down';
        return 'flat';
    });

    protected readonly deltaText = computed(() => {
        const d = this.delta();
        if (d === null) return '';
        if (d > 0) return `+${d}`;
        if (d < 0) return `−${Math.abs(d)}`;
        return '±0';
    });

    /** What assistive tech hears instead of a sign glyph it may not voice. */
    protected readonly deltaSpoken = computed(() => {
        const d = this.delta();
        if (d === null) return '';
        if (d > 0) return `up ${d}`;
        if (d < 0) return `down ${Math.abs(d)}`;
        return 'no change';
    });
}
