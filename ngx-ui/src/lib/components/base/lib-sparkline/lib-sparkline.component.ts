import {
    ChangeDetectionStrategy,
    Component,
    ViewEncapsulation,
    computed,
    input,
    numberAttribute,
} from '@angular/core';

/**
 * A shape, not a chart: where a number has been, in the space a number occupies.
 *
 * Deliberately has no axes, no grid and no legend. A sparkline earns its place
 * by sitting inline next to the current value, so the reader gets the trend
 * without leaving the row. The moment it needs a scale it wants to be a real
 * chart on its own, and this is the wrong component.
 *
 * The last point is marked, because the question a sparkline is asked is almost
 * always "and where is it now".
 *
 * ## Accessibility
 *
 * A picture of numbers is a picture: it renders as `role="img"` with a label
 * that states the range and the latest value, because "a line that goes up"
 * describes nothing to someone who cannot see it. Pass `label` naming the
 * series; the summary is appended for you.
 *
 * Nothing here uses colour alone — the shape carries the meaning, and the
 * accent is emphasis rather than encoding.
 *
 * @example
 * ```html
 * <lib-sparkline label="Daily spend" [values]="[7.96, 10.79, 15.37, 13.45]" unit="$" />
 * ```
 */
@Component({
    selector: 'lib-sparkline',
    standalone: true,
    exportAs: 'libSparkline',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <svg
            class="lib-sparkline__svg"
            [attr.viewBox]="viewBox()"
            preserveAspectRatio="none"
            role="img"
            [attr.aria-label]="summary()">
            @if (area()) {
                <path class="lib-sparkline__area" [attr.d]="areaPath()" />
            }
            <path class="lib-sparkline__line" [attr.d]="linePath()" />
            @if (points().length > 0) {
                <circle
                    class="lib-sparkline__last"
                    [attr.cx]="points()[points().length - 1].x"
                    [attr.cy]="points()[points().length - 1].y"
                    [attr.r]="dotRadius()" />
            }
        </svg>
    `,
    styles: `
        lib-sparkline {
            display: inline-block;
            inline-size: var(--lib-sparkline-width, 7em);
            block-size: var(--lib-sparkline-height, 1.75em);
            color: var(--ui-primary);
        }

        .lib-sparkline__svg {
            display: block;
            inline-size: 100%;
            block-size: 100%;
            overflow: visible;
        }

        .lib-sparkline__line {
            fill: none;
            stroke: currentColor;
            /* Non-scaling so a stretched viewBox does not thin the line to
               nothing at one end and fatten it at the other. */
            vector-effect: non-scaling-stroke;
            stroke-width: 1.5;
            stroke-linecap: round;
            stroke-linejoin: round;
        }

        .lib-sparkline__area {
            fill: currentColor;
            opacity: 0.14;
            stroke: none;
        }

        .lib-sparkline__last {
            fill: currentColor;
            stroke: none;
        }
    `,
})
export class LibSparklineComponent {
    /** The series. Fewer than two points draws nothing — one point is not a trend. */
    readonly values = input.required<readonly number[]>();

    /** What the series is. Required: the summary is built from it. */
    readonly label = input.required<string>();

    /** Prefix for values in the spoken summary, e.g. `$`. */
    readonly unit = input('');

    /** Fill under the line. Off by default; a row of filled sparklines is soup. */
    readonly area = input(false, { transform: (v: boolean | string) => v !== false && v !== 'false' });

    /** Internal drawing space. Only the aspect matters; CSS sets the real size. */
    private readonly width = 100;
    private readonly height = 28;

    protected readonly dotRadius = input(2, { transform: numberAttribute });

    protected readonly viewBox = computed(() => `0 0 ${this.width} ${this.height}`);

    protected readonly points = computed(() => {
        const v = this.values().filter(n => Number.isFinite(n));
        if (v.length < 2) return [];

        const min = Math.min(...v);
        const max = Math.max(...v);
        // A flat series has no range to divide by; draw it down the middle
        // rather than at the top, which is what a naive 0-division produces.
        const span = max - min || 1;
        const flat = max === min;
        const pad = 2;
        const usable = this.height - pad * 2;

        return v.map((n, i) => ({
            x: (i / (v.length - 1)) * this.width,
            y: flat ? this.height / 2 : pad + usable - ((n - min) / span) * usable,
        }));
    });

    protected readonly linePath = computed(() =>
        this.points()
            .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(2)},${p.y.toFixed(2)}`)
            .join(' '),
    );

    protected readonly areaPath = computed(() => {
        const pts = this.points();
        if (pts.length === 0) return '';
        return `${this.linePath()} L${this.width},${this.height} L0,${this.height} Z`;
    });

    protected readonly summary = computed(() => {
        const v = this.values().filter(n => Number.isFinite(n));
        if (v.length === 0) return `${this.label()}: no data`;
        const u = this.unit();
        const fmt = (n: number) => `${u}${Number.isInteger(n) ? n : n.toFixed(2)}`;
        const latest = v[v.length - 1];
        const direction =
            v.length < 2 ? '' : latest > v[0] ? ', trending up' : latest < v[0] ? ', trending down' : ', flat';
        return `${this.label()}: ${v.length} points from ${fmt(Math.min(...v))} to ${fmt(
            Math.max(...v),
        )}, latest ${fmt(latest)}${direction}`;
    });
}
