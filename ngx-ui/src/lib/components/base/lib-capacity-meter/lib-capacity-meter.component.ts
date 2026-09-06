import {
    ChangeDetectionStrategy,
    Component,
    ViewEncapsulation,
    computed,
    input,
    numberAttribute,
} from '@angular/core';

/**
 * How full something is, when the units are countable.
 *
 * Segmented rather than continuous, because the things this measures come in
 * whole units — CPU budget against agents that each cost four, seats against a
 * licence, slots against a queue. A smooth bar at 75% invites the question
 * "three of four, or six of eight?"; eight cells answer it without a tooltip.
 *
 * Above `maxSegments` it falls back to a continuous bar, because past a dozen
 * cells nobody counts them and the segmentation is just noise.
 *
 * ## Accessibility
 *
 * Renders as `role="meter"` with `aria-valuenow` / `min` / `max` and a
 * `aria-valuetext` that says the fraction in words, since "6" alone tells a
 * screen-reader user nothing. `label` is required and names what is being
 * measured.
 *
 * @example
 * ```html
 * <lib-capacity-meter label="CPU budget" [value]="6" [max]="8" />
 * <lib-capacity-meter label="Disk" [value]="412" [max]="1000" unit="GB" />
 * ```
 */
@Component({
    selector: 'lib-capacity-meter',
    standalone: true,
    exportAs: 'libCapacityMeter',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <span
            class="lib-capacity-meter__track"
            role="meter"
            [attr.aria-label]="label()"
            [attr.aria-valuenow]="value()"
            [attr.aria-valuemin]="0"
            [attr.aria-valuemax]="max()"
            [attr.aria-valuetext]="valueText()"
            [attr.data-tone]="tone()"
            [class.is-continuous]="!segmented()">
            @if (segmented()) {
                @for (cell of cells(); track $index) {
                    <span class="lib-capacity-meter__cell" [class.is-filled]="cell"></span>
                }
            } @else {
                <span class="lib-capacity-meter__fill" [style.inline-size.%]="percent()"></span>
            }
        </span>
    `,
    styles: `
        lib-capacity-meter {
            display: inline-block;
            /* Sized by the consumer; these are the instrument defaults. */
            --lib-capacity-meter-cell-width: 0.85em;
            --lib-capacity-meter-height: 1.4em;
        }

        .lib-capacity-meter__track {
            display: flex;
            gap: 2px;
            block-size: var(--lib-capacity-meter-height);
            background: var(--ui-surface-container-highest);
            border-radius: var(--radius-sm);
            overflow: hidden;
        }

        .lib-capacity-meter__cell {
            inline-size: var(--lib-capacity-meter-cell-width);
            background: var(--ui-surface-container-highest);
            transition: background-color var(--ui-motion-state);
        }

        .lib-capacity-meter__cell.is-filled {
            background: var(--lib-capacity-meter-color);
        }

        .lib-capacity-meter__fill {
            background: var(--lib-capacity-meter-color);
            transition: inline-size var(--ui-motion-move);
        }

        /* The fill's percent width needs a definite track width to resolve
           against. Segmented mode gets one intrinsically (fixed-width cells);
           continuous mode has only the percent-sized fill, so the
           shrink-wrapped track collapses to zero and the meter vanishes.
           Default to the segmented mode's max footprint (12 cells + gaps). */
        .lib-capacity-meter__track.is-continuous {
            inline-size: var(--lib-capacity-meter-track-width, 12em);
        }

        /* Tone is derived from fullness, not passed in: "nearly full" is a
           property of the number, and leaving it to the consumer is how two
           meters on one page end up disagreeing about what 90% means. */
        .lib-capacity-meter__track[data-tone='nominal'] {
            --lib-capacity-meter-color: var(--ui-primary);
        }
        .lib-capacity-meter__track[data-tone='high'] {
            --lib-capacity-meter-color: var(--ui-warn, var(--ui-tertiary));
        }
        .lib-capacity-meter__track[data-tone='full'] {
            --lib-capacity-meter-color: var(--ui-error);
        }
    `,
})
export class LibCapacityMeterComponent {
    /** What is being measured. Required — a bare bar measures nothing. */
    readonly label = input.required<string>();

    /** How much is in use. */
    readonly value = input.required({ transform: numberAttribute });

    /** Capacity. */
    readonly max = input.required({ transform: numberAttribute });

    /** Appended to the spoken value: "6 of 8 GB". */
    readonly unit = input('');

    /**
     * Above this, the meter stops drawing cells and becomes a continuous bar.
     * Twelve is where counting stops being faster than reading a number.
     */
    readonly maxSegments = input(12, { transform: numberAttribute });

    protected readonly segmented = computed(
        () => Number.isInteger(this.max()) && this.max() > 0 && this.max() <= this.maxSegments(),
    );

    protected readonly cells = computed(() => {
        const filled = Math.max(0, Math.min(this.value(), this.max()));
        return Array.from({ length: this.max() }, (_, i) => i < filled);
    });

    protected readonly percent = computed(() => {
        const max = this.max();
        if (max <= 0) return 0;
        const raw = Math.max(0, Math.min(100, (this.value() / max) * 100));
        // Rounded before it reaches a style attribute: 412/1000 is
        // 41.199999999999996 in binary floating point, and writing that into the
        // DOM is both unreadable and a source of spurious visual-regression
        // diffs. Two decimals is finer than any display can resolve.
        return Math.round(raw * 100) / 100;
    });

    protected readonly tone = computed(() => {
        const p = this.percent();
        if (p >= 100) return 'full';
        if (p >= 80) return 'high';
        return 'nominal';
    });

    protected readonly valueText = computed(() => {
        const unit = this.unit() ? ` ${this.unit()}` : '';
        return `${this.value()} of ${this.max()}${unit}`;
    });
}
