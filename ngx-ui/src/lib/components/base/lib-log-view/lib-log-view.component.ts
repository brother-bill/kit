import {
    type AfterViewInit,
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    ElementRef,
    ViewEncapsulation,
    computed,
    numberAttribute,
    effect,
    inject,
    input,
    signal,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CdkVirtualScrollViewport, ScrollingModule } from '@angular/cdk/scrolling';
import { LibBtnDirective } from '../lib-button';

/**
 * The visual channel of a line. `muted` is also italic and `accent` is only
 * emphasis, so color is never the sole carrier of meaning (WCAG 1.4.1).
 */
export type LibLogTone = 'default' | 'muted' | 'error' | 'accent';

/** One streamed log entry. */
export interface LibLogLine {
    /** Stable identity across appends — a sequence number or id. */
    readonly id: string | number;
    /**
     * The output. Usually one line; embedded newlines are split into further
     * rows so a multi-line entry cannot overflow its fixed-height slot.
     */
    readonly text: string;
    /** Visual channel. Defaults to `default` (plain output). */
    readonly tone?: LibLogTone;
}

/** What one rendered row carries after entries are split on newlines. */
interface LogRow {
    readonly key: string | number;
    readonly text: string;
    readonly tone: LibLogTone;
}

/**
 * A virtualized, tail-following log surface.
 *
 * Built for logs that stream while you watch them — an agent job over SSE, a
 * deploy, a test run. Only the visible window is in the DOM (CDK virtual
 * scroll, fixed row height), so a five-figure line count costs what a screen
 * of text costs.
 *
 * ## Follow-tail
 *
 * Pinned to the bottom by default: every appended batch re-pins the view.
 * Scrolling up detaches — the view holds its place while output keeps
 * arriving, and a "Jump to latest" control (with a count of what arrived
 * since) reattaches. Scrolling back to the bottom yourself also reattaches,
 * which is what every terminal does. Keyboard: the log region is focusable,
 * so PageUp/arrows scroll (and detach), and End scrolls to the bottom (and
 * reattaches).
 *
 * ## Typeface
 *
 * The system mono stack, deliberately not `--ui-font-family-mono` — a
 * 200-column log line should render in the reader's own terminal font, and it
 * costs nothing (fleet-ui-2026-09.md). Long lines never widen the page: they
 * scroll horizontally inside the component, with the optional line-number
 * gutter pinned.
 *
 * ## Copying
 *
 * Line numbers live in CSS generated content, so native drag-selection always
 * yields plain text without them. For ranges longer than the rendered window
 * (which native selection cannot cross in a virtualized list), the toolbar
 * takes a from/to line pair — clicking a line fills it, shift-click extends —
 * and the Copy button writes that slice (or everything) to the clipboard as
 * plain text.
 *
 * ## Live-region policy
 *
 * The region is `role="log"` with `aria-live="off"`, overriding the role's
 * implicit polite live-ness: a job that prints thousands of lines must not
 * read thousands of lines into a screen reader. While a job runs, a
 * screen-reader user hears *nothing* they did not ask for. What is announced
 * (one `role="status"` region) is only the outcome of their own actions:
 * following paused/resumed, and copy results. The running line count is
 * ordinary toolbar text, readable on demand. Because only the rendered window
 * exists in the DOM, browsing the log with a virtual cursor covers roughly a
 * screenful around the scroll position — "Copy all" is the reliable way to
 * take the whole log somewhere better suited to reading it.
 *
 * @example
 * ```html
 * <lib-log-view label="Job #244 log" [lines]="logLines()" lineNumbers />
 * ```
 */
@Component({
    selector: 'lib-log-view',
    standalone: true,
    exportAs: 'libLogView',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ScrollingModule, LibBtnDirective],
    host: {
        '[style.--lib-log-view-digits]': 'digits()',
        '[style.--lib-log-view-cols]': 'layout().maxCols',
        '[class.lib-log-view--min-lines]': 'minLines() > 0',
        '[style.--lib-log-view-min-lines]': 'minLines() > 0 ? minLines() : null',
        '(click)': 'onHostClick($event)',
    },
    template: `
        <div class="lib-log-view__bar">
            <span class="lib-log-view__count">
                {{ count() }} {{ count() === 1 ? 'line' : 'lines' }}
            </span>
            <span class="lib-log-view__grow"></span>
            <span class="lib-log-view__range">
                <input
                    class="lib-log-view__field"
                    type="number"
                    inputmode="numeric"
                    min="1"
                    [attr.max]="count()"
                    aria-label="Copy from line"
                    [value]="rangeFrom() ?? ''"
                    (input)="onRangeInput('from', $event)" />
                <span aria-hidden="true">–</span>
                <input
                    class="lib-log-view__field"
                    type="number"
                    inputmode="numeric"
                    min="1"
                    [attr.max]="count()"
                    aria-label="Copy to line"
                    [value]="rangeTo() ?? ''"
                    (input)="onRangeInput('to', $event)" />
            </span>
            @if (range() !== null) {
                <button libBtn size="sm" type="button" (click)="clearRange()">Clear</button>
            }
            <button libBtn size="sm" type="button" [disabled]="count() === 0" (click)="copy()">
                {{ copyLabel() }}
            </button>
        </div>

        <cdk-virtual-scroll-viewport
            class="lib-log-view__viewport"
            role="log"
            aria-live="off"
            tabindex="0"
            [attr.aria-label]="label()"
            [itemSize]="itemSize()"
            [minBufferPx]="itemSize() * 12"
            [maxBufferPx]="itemSize() * 24">
            <div
                class="lib-log-view__line"
                *cdkVirtualFor="let row of rows(); let i = index; trackBy: trackByKey"
                [attr.data-index]="i"
                [attr.data-line]="lineNumbers() ? i + 1 : null"
                [attr.data-tone]="row.tone"
                [class.is-selected]="isInRange(i + 1)">{{ row.text }}</div>
            @if (count() === 0) {
                <div class="lib-log-view__empty">{{ emptyLabel() }}</div>
            }
        </cdk-virtual-scroll-viewport>

        @if (!following()) {
            <button
                libBtn="primary"
                appearance="tonal"
                size="sm"
                type="button"
                class="lib-log-view__resume"
                (click)="resumeFollow()">
                @if (newSinceDetach() > 0) {
                    Jump to latest — {{ newSinceDetach() }} new
                } @else {
                    Jump to latest
                }
            </button>
        }

        <div class="lib-log-view__status" role="status">{{ announcement() }}</div>
        <div class="lib-log-view__probe" #probe aria-hidden="true">M</div>
    `,
    styles: `
        lib-log-view {
            position: relative;
            display: flex;
            flex-direction: column;
            min-block-size: 0;
            block-size: var(--lib-log-view-height, 24rem);
            border: 1px solid var(--ui-outline-variant);
            border-radius: 8px;
            overflow: hidden;
            background: var(--lib-log-view-ground, var(--ui-surface-container-highest));

            /* The system mono stack, deliberately NOT var(--ui-font-family-mono):
               that token carries a brand face, and a log should render in the
               reader's own terminal font (fleet-ui-2026-09.md). */
            font-family:
                ui-monospace, 'SF Mono', Menlo, Consolas, 'Liberation Mono', 'DejaVu Sans Mono',
                monospace;
            font-size: var(--lib-log-view-font-size, 0.8125rem);
            line-height: 1.5;
            color: var(--ui-on-surface);
        }

        .lib-log-view__bar {
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            gap: 0.25rem 0.5rem;
            padding: 0.25rem 0.625rem;
            border-block-end: 1px solid var(--ui-outline-variant);
            background: var(--ui-surface-container);
            font: var(--ui-body-small);
            color: var(--ui-on-surface);
        }

        .lib-log-view__count {
            color: var(--ui-on-surface-variant);
            font-variant-numeric: tabular-nums;
        }

        .lib-log-view__grow {
            flex: 1;
        }

        .lib-log-view__range {
            display: inline-flex;
            align-items: center;
            gap: 0.25rem;
            color: var(--ui-on-surface-variant);
        }

        .lib-log-view__field {
            inline-size: 5.5ch;
            padding: 0.125rem 0.25rem;
            border: 1px solid var(--ui-outline);
            border-radius: 4px;
            background: var(--ui-surface);
            color: var(--ui-on-surface);
            font: inherit;
            font-variant-numeric: tabular-nums;
        }

        .lib-log-view__field:focus-visible {
            outline: 2px solid var(--ui-primary);
            outline-offset: 1px;
        }

        .lib-log-view__viewport {
            flex: 1;
            min-block-size: 0;
        }

        /* minLines: a flex parent may shrink the view, but never below its
           bar plus that many rows, so the bar's controls and some of the log
           stay on screen. min-content is the bar plus the viewport's own
           floor (the probe and the status are out of flow); whatever holds
           the view then has to scroll to it, which is reachable, where a
           view squeezed under its bar is clipped by its own overflow. */
        lib-log-view.lib-log-view--min-lines {
            min-block-size: min-content;
        }

        lib-log-view.lib-log-view--min-lines .lib-log-view__viewport {
            min-block-size: calc(var(--lib-log-view-min-lines) * 1lh);
        }

        .lib-log-view__viewport:focus-visible {
            outline: 2px solid var(--ui-primary);
            outline-offset: -2px;
        }

        .lib-log-view__line {
            box-sizing: border-box;
            /* No wrapping: long lines scroll horizontally inside the viewport,
               never widening the page — and every row stays exactly one
               itemSize tall, which is what keeps the virtual maths honest. */
            white-space: pre;
            padding-inline: 0.75ch 1ch;
            /* Floor the row width at the longest line in the whole log, so the
               horizontal scrollbar doesn't resize as the rendered window moves
               past shorter lines. Approximate for tabs and wide glyphs — a
               longer *rendered* line still wins, this only steadies the rest. */
            min-inline-size: calc(var(--lib-log-view-cols, 0) * 1ch + 1.75ch);
        }

        .lib-log-view__line[data-line] {
            padding-inline-start: calc(var(--lib-log-view-digits, 3) * 1ch + 2.5ch);
            min-inline-size: calc(
                (var(--lib-log-view-cols, 0) + var(--lib-log-view-digits, 3)) * 1ch + 3.5ch
            );
        }

        /* The gutter is CSS generated content on purpose: it can never appear
           in copied text. Sticky, so it stays put while a long line scrolls
           underneath it. */
        .lib-log-view__line[data-line]::before {
            content: attr(data-line);
            position: sticky;
            inset-inline-start: 0;
            display: inline-block;
            box-sizing: border-box;
            inline-size: calc(var(--lib-log-view-digits, 3) * 1ch + 1.75ch);
            margin-inline-start: calc(-1 * (var(--lib-log-view-digits, 3) * 1ch + 2.5ch));
            margin-inline-end: 0.75ch;
            padding-inline-end: 1ch;
            text-align: end;
            font-style: normal;
            color: var(--ui-on-surface-variant);
            background: var(--lib-log-view-ground, var(--ui-surface-container-highest));
            user-select: none;
            -webkit-user-select: none;
        }

        .lib-log-view__line[data-tone='muted'] {
            color: var(--ui-on-surface-variant);
            font-style: italic;
        }

        .lib-log-view__line[data-tone='error'] {
            color: var(--ui-error);
        }

        .lib-log-view__line[data-tone='accent'] {
            color: var(--ui-primary);
        }

        /* Selection is a wash plus an edge bar — never color alone. */
        .lib-log-view__line.is-selected {
            background: color-mix(in srgb, var(--ui-primary) 12%, transparent);
            box-shadow: inset 2px 0 0 var(--ui-primary);
        }

        .lib-log-view__line.is-selected[data-line]::before {
            background: color-mix(
                in srgb,
                var(--ui-primary) 12%,
                var(--lib-log-view-ground, var(--ui-surface-container-highest))
            );
        }

        .lib-log-view__empty {
            padding: 0.75rem;
            color: var(--ui-on-surface-variant);
            font-style: italic;
            white-space: normal;
        }

        .lib-log-view__resume {
            position: absolute;
            inset-block-end: 0.75rem;
            inset-inline-start: 50%;
            translate: -50% 0;
            animation: lib-log-view-rise var(--ui-motion-duration-base) var(--ui-motion-ease-enter)
                both;
        }

        @keyframes lib-log-view-rise {
            from {
                opacity: 0;
                translate: -50% calc(0.5rem * var(--ui-motion-shift));
            }
        }

        /* An unrendered twin of a log row: its measured height is the one
           number the fixed-size virtual scroll strategy runs on, so zoom and
           forced text-spacing overrides re-measure instead of clipping. */
        .lib-log-view__probe {
            position: absolute;
            inset-block-start: 0;
            visibility: hidden;
            pointer-events: none;
            white-space: pre;
        }

        .lib-log-view__status {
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
export class LibLogViewComponent implements AfterViewInit {
    /** The log so far. Append-friendly: rows are tracked by entry id. */
    readonly lines = input.required<readonly LibLogLine[]>();

    /** Accessible name of the log region. Required — "log" names nothing. */
    readonly label = input.required<string>();

    /** Render a line-number gutter. Numbers never appear in copied text. */
    readonly lineNumbers = input(false, {
        transform: (v: boolean | string) => v !== false && v !== 'false',
    });

    /** What an empty log says. */
    readonly emptyLabel = input('No output yet.');

    /**
     * The fewest rows the view keeps when a flex parent shrinks it (its
     * `--lib-log-view-height` is a preferred size, not a floor). Above 0 the
     * bar is kept whole too, so the container must scroll to what does not
     * fit. 0, the default, lets the view shrink to nothing.
     */
    readonly minLines = input(0, { transform: numberAttribute });

    private readonly followState = signal(true);

    /** Whether the view is pinned to the tail. */
    readonly following = this.followState.asReadonly();

    private readonly detachedAt = signal(0);
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly destroyRef = inject(DestroyRef);
    private readonly viewportRef = viewChild(CdkVirtualScrollViewport);
    private readonly probe = viewChild.required<ElementRef<HTMLElement>>('probe');
    private scrollPending = false;

    /** Measured height of one row, in px. Everything virtual hangs off this. */
    protected readonly itemSize = signal(20);
    protected readonly announcement = signal('');
    protected readonly rangeFrom = signal<number | null>(null);
    protected readonly rangeTo = signal<number | null>(null);

    protected readonly layout = computed(() => {
        const rows: LogRow[] = [];
        let maxCols = 0;
        for (const line of this.lines()) {
            const tone = line.tone ?? 'default';
            const parts = line.text.split('\n');
            for (let j = 0; j < parts.length; j++) {
                const text = parts[j];
                if (text.length > maxCols) maxCols = text.length;
                rows.push({
                    key: parts.length === 1 ? line.id : `${line.id} ${j}`,
                    text,
                    tone,
                });
            }
        }
        return { rows, maxCols };
    });

    protected readonly rows = computed(() => this.layout().rows);
    protected readonly count = computed(() => this.rows().length);
    protected readonly digits = computed(() => String(Math.max(this.count(), 1)).length);

    protected readonly newSinceDetach = computed(() =>
        this.following() ? 0 : Math.max(0, this.count() - this.detachedAt()),
    );

    /** The 1-based, clamped, order-normalized copy range, or null for "all". */
    protected readonly range = computed<readonly [number, number] | null>(() => {
        const n = this.count();
        const from = this.rangeFrom();
        const to = this.rangeTo();
        if (n === 0 || (from === null && to === null)) return null;
        const a = Math.min(Math.max(from ?? 1, 1), n);
        const b = Math.min(Math.max(to ?? n, 1), n);
        return a <= b ? [a, b] : [b, a];
    });

    protected readonly copyLabel = computed(() => {
        const r = this.range();
        if (r === null) return 'Copy all';
        return r[0] === r[1] ? `Copy line ${r[0]}` : `Copy lines ${r[0]}–${r[1]}`;
    });

    protected readonly trackByKey = (_: number, row: LogRow): string | number => row.key;

    constructor() {
        // Re-pin the tail whenever rows land or the row height changes.
        effect(() => {
            this.rows();
            this.itemSize();
            if (this.followState()) this.scrollToBottomSoon();
        });
    }

    ngAfterViewInit(): void {
        if (typeof window === 'undefined') return;
        this.measureRow();

        if (typeof ResizeObserver !== 'undefined') {
            const observer = new ResizeObserver(() => {
                // Font-size, zoom or text-spacing changed the row, or the
                // container itself resized — re-measure, re-pin.
                this.measureRow();
                if (this.followState()) this.scrollToBottomSoon();
            });
            observer.observe(this.probe().nativeElement);
            observer.observe(this.host.nativeElement);
            this.destroyRef.onDestroy(() => observer.disconnect());
        }

        this.viewportRef()
            ?.elementScrolled()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(() => this.onScrolled());
    }

    /** Reattach to the tail. Also what the "Jump to latest" control calls. */
    resumeFollow(): void {
        this.attach();
        this.scrollToBottomSoon();
    }

    protected onScrolled(): void {
        const viewport = this.viewportRef();
        if (!viewport) return;
        const bottom = viewport.measureScrollOffset('bottom');
        // Within a row of the bottom counts as "at" it — momentum scrolling
        // and fractional row heights never land on exactly zero.
        const atBottom = bottom <= Math.max(4, this.itemSize() * 0.75);
        if (atBottom === this.followState()) return;
        if (atBottom) this.attach();
        else this.detach();
    }

    protected onRangeInput(which: 'from' | 'to', event: Event): void {
        const raw = (event.target as HTMLInputElement).value;
        const parsed = raw.trim() === '' ? null : Math.floor(Number(raw));
        const value = parsed !== null && Number.isFinite(parsed) ? parsed : null;
        (which === 'from' ? this.rangeFrom : this.rangeTo).set(value);
    }

    protected clearRange(): void {
        this.rangeFrom.set(null);
        this.rangeTo.set(null);
    }

    protected isInRange(lineNo: number): boolean {
        const r = this.range();
        return r !== null && lineNo >= r[0] && lineNo <= r[1];
    }

    protected async copy(): Promise<void> {
        const rows = this.rows();
        if (rows.length === 0) return;
        const [from, to] = this.range() ?? [1, rows.length];
        const text = rows
            .slice(from - 1, to)
            .map(r => r.text)
            .join('\n');
        try {
            await navigator.clipboard.writeText(text);
            const n = to - from + 1;
            this.announce(n === 1 ? 'Copied 1 line.' : `Copied ${n} lines.`);
        } catch {
            this.announce('Copy failed — clipboard access was refused.');
        }
    }

    /**
     * Line clicks are a mouse shortcut for the from/to fields: click anchors,
     * shift-click extends, clicking the single selected line clears. One
     * delegated listener instead of one per rendered row; the keyboard path is
     * the fields themselves.
     */
    protected onHostClick(event: MouseEvent): void {
        const line = (event.target as Element | null)?.closest('.lib-log-view__line');
        if (!(line instanceof HTMLElement)) return;
        // A click that ends a drag-selection is the selection, not a pick.
        const selection = window.getSelection();
        if (selection && !selection.isCollapsed) return;
        const index = Number(line.dataset['index']);
        if (!Number.isFinite(index)) return;
        const lineNo = index + 1;
        if (event.shiftKey && this.rangeFrom() !== null) {
            this.rangeTo.set(lineNo);
        } else if (this.rangeFrom() === lineNo && this.rangeTo() === lineNo) {
            this.clearRange();
        } else {
            this.rangeFrom.set(lineNo);
            this.rangeTo.set(lineNo);
        }
    }

    private attach(): void {
        this.followState.set(true);
        this.announce('Following live output.');
    }

    private detach(): void {
        this.followState.set(false);
        this.detachedAt.set(this.count());
        this.announce('Following paused — the view holds its place.');
    }

    private measureRow(): void {
        const height = this.probe().nativeElement.getBoundingClientRect().height;
        if (height > 0 && height !== this.itemSize()) this.itemSize.set(height);
    }

    private scrollToBottomSoon(): void {
        if (this.scrollPending || typeof requestAnimationFrame === 'undefined') return;
        this.scrollPending = true;
        // Next frame, so the viewport has ingested the new data length first.
        requestAnimationFrame(() => {
            this.scrollPending = false;
            if (!this.followState()) return;
            // Instant, never smooth: the tail advances on every streamed
            // batch, and a smooth scroll racing a stream never settles.
            this.viewportRef()?.scrollTo({ bottom: 0 });
        });
    }

    private announce(message: string): void {
        // Clear-then-set so repeating an identical message (two copies in a
        // row) still mutates the live region and is re-announced.
        this.announcement.set('');
        setTimeout(() => this.announcement.set(message));
    }
}
