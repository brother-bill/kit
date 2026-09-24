import {
    ChangeDetectionStrategy,
    Component,
    computed,
    effect,
    ElementRef,
    inject,
    input,
    model,
    output,
    signal,
    viewChild,
    ViewEncapsulation,
    type AfterViewInit,
    type OnDestroy,
} from '@angular/core';
import { NativeDateHelper, NATIVE_DATE_FORMATS } from './native-date-adapter';
import { LibIconComponent } from '../lib-icon/lib-icon.component';
import { LibCheckboxComponent } from '../lib-checkbox/lib-checkbox.component';
import { Grid, GridRow, GridCell, GridCellWidget } from '@angular/aria/grid';
import { CurrencyPipe, NgClass, formatCurrency, getCurrencySymbol } from '@angular/common';
import { LOCALE_ID } from '@angular/core';
import { LibToolTipDirective } from '../lib-tooltip/lib-tooltip.directive';
import { CdkVirtualScrollViewport, CdkVirtualForOf } from '@angular/cdk/scrolling';
import { Subject, Subscription } from 'rxjs';
import { outputFromObservable } from '@angular/core/rxjs-interop';
import type {
    CalendarDayCell,
    CalendarDayData,
    CalendarMonthBlock,
    CalendarDayActivateEvent,
    CalendarDayContextMenuEvent,
    CalendarVisibleRangeEvent,
    CalendarWeekday,
} from './lib-grid-calendar.types';
import { LibCalendarVirtualScrollDirective } from './lib-grid-calendar-scroll-strategy';

const DAYS_PER_WEEK = 7;

/**
 * How long after a keyboard-opened context menu a `contextmenu` event is
 * taken to be the same key press echoing, not a new request.
 */
const KEYBOARD_CONTEXT_MENU_ECHO_MS = 500;

/**
 * Number of months to generate on each side of the center date initially.
 * Total months = (MONTHS_RANGE * 2) + 1 = 25 months (~2 years)
 */
const MONTHS_RANGE = 12;

/**
 * Number of months to add when reaching the edge during infinite scroll.
 */
const MONTHS_TO_ADD = 12;

/**
 * When within this many months of the edge, load more months.
 */
const INFINITE_SCROLL_THRESHOLD = 3;

/** Default week row height in pixels (conservative estimate for larger viewports) */
const DEFAULT_WEEK_ROW_HEIGHT = 165;

/** Default month header height in pixels */
const DEFAULT_MONTH_HEADER_HEIGHT = 56;

/**
 * Fit-mode row thresholds, in rem so they follow the root font size the same
 * way the amounts' CSS sizes do (the ladder is drawn in the stylesheet's fit
 * section). The fit-mode cell chrome is 0.6875rem: 0.4375rem of vertical
 * button padding, 0.125rem of day-data padding, the 0.125rem cell gap. The
 * day number is 0.3 × the row, capped at 1.5rem; an amount line is 1.25 ×
 * its size.
 *
 * - Two amount lines only when both fit at title-medium (1rem), never at the
 *   floor: 1.5 + 2 × 1.25 + 0.0625 gap + chrome ≈ 4.75rem. Below 5rem the
 *   cell prefers ONE larger line — the ± net — over two small ones.
 * - One line at the label-large floor (0.875rem → 1.09375rem): a 0.9rem day
 *   number + 1.09375 + chrome ≈ 2.7rem. Below 3rem even that goes; the day
 *   keeps its number and a net-direction dot, with the figures in the
 *   tooltip and aria-label.
 * - Title-large (1.375rem) is the two-line ceiling from 6rem, where a fifth
 *   of the row (the CSS scale) is already past title-medium.
 */
const FIT_ROOMY_ROW_REM = 6;
const FIT_COMPACT_ROW_REM = 5;
const FIT_TINY_ROW_REM = 3;

/**
 * Viewport width from which the readable floor is enforced (the CSS floor in
 * the stylesheet uses the same `64rem` media query — keep them aligned).
 */
const READABLE_FLOOR_MIN_WIDTH = '(min-width: 64rem)';

/**
 * Accessible, infinitely scrollable calendar grid component.
 *
 * Features:
 * - Infinite virtual scrolling through months (past and future)
 * - Full keyboard navigation using Angular Aria Grid
 * - WCAG AA compliant accessibility
 * - Displays aggregated data (inflow/outflow) per day
 * - Themeable via CSS custom properties
 * - CDK Virtual Scroll for optimal performance
 *
 * @example
 * ```html
 * <lib-grid-calendar
 *   [dayData]="transactionsByDate"
 *   [selectedDate]="selectedDate()"
 *   (dayActivate)="onDayActivate($event)"
 *   (visibleRangeChange)="onVisibleRangeChange($event)">
 * </lib-grid-calendar>
 * ```
 */
@Component({
    selector: 'lib-grid-calendar',
    standalone: true,
    imports: [
        LibIconComponent,
        LibCheckboxComponent,
        Grid,
        GridRow,
        GridCell,
        GridCellWidget,
        CurrencyPipe,
        NgClass,
        LibToolTipDirective,
        CdkVirtualScrollViewport,
        CdkVirtualForOf,
        LibCalendarVirtualScrollDirective,
    ],
    templateUrl: './lib-grid-calendar.component.html',
    styleUrls: ['./lib-grid-calendar.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        class: 'lib-grid-calendar',
        '[class.lib-grid-calendar--fit]': 'fitMonth()',
        '[style.--calendar-fit-block-height.px]': 'fitMonth() ? fitBlockHeight() : null',
    },
})
export class LibGridCalendarComponent implements AfterViewInit, OnDestroy {
    private readonly dateAdapter = new NativeDateHelper();
    private readonly dateFormats = NATIVE_DATE_FORMATS;
    private readonly elementRef = inject(ElementRef);

    // ==================== Inputs ====================

    /**
     * Map of date keys (YYYY-MM-DD) to aggregated day data.
     * Used to display inflow/outflow totals in each cell.
     */
    readonly dayData = input<Map<string, CalendarDayData>>(new Map());

    /**
     * The currently selected date.
     */
    readonly selectedDate = input<Date | null>(null);

    /**
     * The initial date to scroll to on mount.
     * Defaults to today if not specified.
     */
    readonly initialDate = input<Date | null>(null);

    /**
     * Start date of the filter range.
     * When set (along with dateRangeEnd), only months within this range are shown.
     * When null/undefined, "All Time" mode with infinite scrolling is enabled.
     */
    readonly dateRangeStart = input<Date | null>(null);

    /**
     * End date of the filter range.
     * When set (along with dateRangeStart), only months within this range are shown.
     * When null/undefined, "All Time" mode with infinite scrolling is enabled.
     */
    readonly dateRangeEnd = input<Date | null>(null);

    /**
     * Number of buffer months to show before/after the filtered range.
     * Buffer months are visible but disabled (non-interactive).
     * Only applies when dateRangeStart/End are set.
     */
    readonly bufferMonths = input<number>(1);

    /**
     * Currency code for formatting amounts.
     */
    readonly currencyCode = input<string>('USD');

    /**
     * Whether to show inflow amounts in cells.
     */
    readonly showInflow = input<boolean>(true);

    /**
     * Whether to show outflow amounts in cells.
     */
    readonly showOutflow = input<boolean>(true);

    /**
     * Accessible label for the calendar grid.
     */
    readonly ariaLabel = input<string>('Transaction calendar');

    /**
     * The word for a projected (predicted, not yet settled) occurrence. It
     * names the gold marker in the tooltip and in each day's accessible
     * label, so the distinction survives without colour — the consumer owns
     * the translation, as it does for `ariaLabel`.
     */
    readonly projectedLabel = input<string>('Projected');

    /**
     * Height of each week row in pixels (for virtual scroll calculations).
     */
    readonly weekRowHeight = input<number>(DEFAULT_WEEK_ROW_HEIGHT);

    /**
     * FIT THE MONTH TO THE VIEWPORT. Every month block becomes exactly as
     * tall as the scroll viewport and its week rows share the height left
     * under the month header, so a whole month is always on screen with no
     * scrolling inside it. Cells stop being square. The height is measured
     * from the host, so give the calendar a real height.
     */
    readonly fitMonth = input<boolean>(false);

    /**
     * Month block height in fit mode. Normally the viewport height; on
     * viewports at or above the 64rem readable-floor rung it never goes
     * below what six rows need at `FIT_TINY_ROW_REM` — when the height
     * budget squeezes harder than that, the month overflows the viewport
     * and scrolls a little instead of shrinking the amounts further.
     */
    protected readonly fitBlockHeight = signal(0);

    /** Root font size in px, so the rem thresholds track a fluid root. */
    private readonly rootFontPx = signal(16);

    /** Row height for one month in fit mode: the space under the header, split by its weeks. */
    protected fitRowHeight(month: CalendarMonthBlock): number {
        // A few pixels of slack: the table sits a hair below the header's
        // measured box, and a row that overshoots the block is a clipped row.
        const usable = this.fitBlockHeight() - this.monthHeaderHeight() - 6;
        return Math.max(24, Math.floor(usable / Math.max(1, month.weeks.length)));
    }

    /**
     * Fit mode with rows tall enough to lift the two-line ceiling from
     * title-medium to title-large (`.month-block--roomy`).
     */
    protected fitRoomy(month: CalendarMonthBlock): boolean {
        return this.fitMonth() && this.fitRowHeight(month) >= FIT_ROOMY_ROW_REM * this.rootFontPx();
    }

    /**
     * Fit mode, and the rows are too short for the day number AND two lines
     * of amounts at title-medium. Below this a day shows ONE line: the
     * inflow or the outflow if there is only one, or a ± net when there are
     * both, with the breakdown in a tooltip. Above it, the two lines as
     * usual. The thresholds' arithmetic is documented at their declarations.
     */
    protected fitCompact(month: CalendarMonthBlock): boolean {
        return this.fitMonth() && this.fitRowHeight(month) < FIT_COMPACT_ROW_REM * this.rootFontPx();
    }

    /**
     * Fit mode with rows too short for even the net at the readable floor:
     * the number and a net-direction dot, amounts in tooltip + aria-label.
     * On ≥64rem viewports the row floor in `calculateHeightsFromWidth`
     * prevents this rung entirely; it exists for narrow viewports.
     */
    protected fitTiny(month: CalendarMonthBlock): boolean {
        return this.fitMonth() && this.fitRowHeight(month) < FIT_TINY_ROW_REM * this.rootFontPx();
    }

    private readonly locale = inject(LOCALE_ID);

    /** "In +$2,450 · Out −$87": the tooltip behind a compact day's one line. */
    protected dayBreakdown(data: CalendarDayData | undefined): string {
        if (!data) return '';
        const money = (v: number): string =>
            formatCurrency(v, this.locale, getCurrencySymbol(this.currencyCode(), 'narrow'), this.currencyCode(), '1.0-0');
        const parts: string[] = [];
        if (data.inflow) parts.push(`In +${money(data.inflow)}`);
        if (data.outflow) parts.push(`Out −${money(data.outflow)}`);
        if (data.inflow && data.outflow) parts.push(`Net ${data.inflow >= data.outflow ? '+' : '−'}${money(Math.abs(data.inflow - data.outflow))}`);
        // The projected share, named rather than merely tinted: the gold is a
        // second channel, not the only one (WCAG 1.4.1).
        if (data.projectedInflow) parts.push(`${this.projectedLabel()} +${money(data.projectedInflow)}`);
        if (data.projectedOutflow) parts.push(`${this.projectedLabel()} −${money(data.projectedOutflow)}`);
        return parts.join(' · ');
    }

    /**
     * The day button's accessible name: the date, plus the amount breakdown
     * when the day has data. The visible amounts sit inside the button but an
     * aria-label overrides inner text — and in the compact/tiny fit rungs
     * part or all of the figures leave the cell entirely, so the label is the
     * only channel that always carries them.
     */
    protected cellAriaLabel(cell: CalendarDayCell): string {
        const data = this.getDayData(cell);
        if (!data || data.count === 0) return cell.ariaLabel;
        const parts = [cell.ariaLabel, this.dayBreakdown(data)].filter(Boolean);
        // Said in words, not only in gold: a projected day announces itself
        // even when the figures behind it are zero.
        if (data.projectedCount) parts.push(`${this.projectedLabel()}: ${data.projectedCount}`);
        return parts.join(', ');
    }

    /**
     * Height of the month header in pixels (for virtual scroll calculations).
     */
    readonly monthHeaderHeight = input<number>(DEFAULT_MONTH_HEADER_HEIGHT);

    /**
     * Enable debug logging for virtual scroll.
     */
    readonly debugMode = input<boolean>(false);

    /**
     * Selection mode for day cells.
     * - 'none': No selection allowed
     * - 'single': Only one day can be selected at a time
     * - 'multi': Multiple days can be selected (with checkboxes, shift/ctrl+click)
     */
    readonly selectionMode = input<'none' | 'single' | 'multi'>('single');

    /**
     * Set of selected date keys (YYYY-MM-DD format).
     * Two-way bindable with [(selectedKeys)].
     */
    readonly selectedKeys = model<Set<string>>(new Set());

    /**
     * Set of date keys that should show indeterminate checkbox state.
     * Used when only some transactions on a date are selected.
     */
    readonly indeterminateKeys = input<Set<string>>(new Set());

    // ==================== Outputs ====================

    /**
     * Emitted when a day cell is activated (clicked, Enter, or Space).
     */
    readonly dayActivate = output<CalendarDayActivateEvent>();

    /**
     * Backs `dayContextMenu`. A Subject rather than `output()` for one
     * reason: `observed` says whether a template is listening, and the
     * browser's menu is only worth taking away when someone will replace it.
     */
    private readonly dayContextMenuRequests = new Subject<CalendarDayContextMenuEvent>();

    /**
     * Emitted when a day asks for its context menu — right-click, Shift+F10,
     * or the ContextMenu key. The browser's own menu is suppressed only when
     * something is listening, so a calendar without a consumer menu keeps the
     * native one.
     */
    readonly dayContextMenu = outputFromObservable(this.dayContextMenuRequests);

    /**
     * Emitted when the visible month range changes during scrolling.
     */
    readonly visibleRangeChange = output<CalendarVisibleRangeEvent>();

    /**
     * Emitted when the selected date changes.
     */
    readonly selectedDateChange = output<Date>();

    /**
     * Emitted when the selection changes (multi-select mode).
     * Use this instead of selectedKeysChange for explicit event handling.
     */
    readonly selectionChange = output<Set<string>>();

    // ==================== View Children ====================

    /** Reference to the CDK virtual scroll viewport */
    private readonly virtualViewport = viewChild<CdkVirtualScrollViewport>('virtualViewport');

    /** Reference to the virtual scroll directive for imperative control */
    private readonly virtualScrollDirective = viewChild<LibCalendarVirtualScrollDirective>(
        LibCalendarVirtualScrollDirective,
    );

    // ==================== Internal State ====================

    /** Array of month blocks to render */
    readonly monthBlocks = signal<CalendarMonthBlock[]>([]);

    /** Currently visible month (for header display) */
    readonly currentVisibleMonth = signal<Date>(new Date());

    /** Whether the initial scroll to the target date is complete */
    readonly isReady = signal<boolean>(false);

    /** Subscriptions to clean up */
    private subscriptions = new Subscription();

    /** Resize observer for clearing height cache on resize */
    private resizeObserver: ResizeObserver | null = null;
    /** Fit mode: the pending month-edge snap after a wheel or drag. */
    private snapTimer: ReturnType<typeof setTimeout> | null = null;
    private onViewportScroll = (): void => {
        if (!this.fitMonth()) return;
        if (this.snapTimer) clearTimeout(this.snapTimer);
        this.snapTimer = setTimeout(() => this.snapToMonth(), 140);
    };

    /**
     * Fit mode: land on a month edge once the scrolling stops. Every block is
     * exactly the viewport, so the nearest edge is a division; a smooth
     * scrollToIndex takes the viewport there. Done here rather than with CSS
     * scroll-snap, which fought the virtual scroller's own positioning.
     */
    private snapToMonth(): void {
        const viewport = this.virtualViewport();
        const directive = this.virtualScrollDirective();
        const block = this.fitBlockHeight();
        if (!viewport || !directive || !block || !this.isReady()) return;
        const offset = viewport.measureScrollOffset();
        const blocks = this.monthBlocks();
        const viewportSize = viewport.getViewportSize();
        // The month under the middle of the viewport. Equal to
        // round(offset / block) while blocks fit the viewport exactly, and
        // still correct when the readable floor makes them taller than it.
        const index = Math.max(
            0,
            Math.min(blocks.length - 1, Math.floor((offset + viewportSize / 2) / block)),
        );
        // The label follows the block under the viewport once the scrolling
        // has settled. The strategy skips scroll events within 10px of the
        // last one it processed, so the final event of a smooth scroll can
        // go unreported and leave the label on a month the grid has left.
        if (blocks[index]) this.currentVisibleMonth.set(blocks[index].date);
        // Readable floor engaged: blocks are taller than the viewport, so a
        // month scrolls internally — snapping to its top edge would yank the
        // bottom rows back out of reach.
        if (block > viewportSize + 2) return;
        if (Math.abs(offset - index * block) < 2) return;
        directive.scrollToIndex(index, 'smooth');
    }

    /** Flag to prevent multiple infinite scroll operations */
    private isLoadingMoreMonths = false;

    /** Anchor dateKey for shift-click range selection */
    private selectionAnchor: string | null = null;

    // ==================== Drag Selection State ====================
    //
    // Drag selection allows users to click and drag to select multiple days.
    // Works by tracking pointer events and selecting all days the pointer passes over.
    //

    /** Whether a drag selection operation is in progress */
    private isDragSelecting = false;

    /** The date key where drag selection started */
    private dragStartDateKey: string | null = null;

    /** Whether the user has actually moved during drag (vs just clicking) */
    private hasDragged = false;

    /** Flag to skip click event after drag selection ends (click fires after pointerup) */
    private skipNextClick = false;

    /** Starting position for drag threshold calculation */
    private dragStartPosition: { x: number; y: number } | null = null;

    /** Minimum pixels to move before drag selection activates (prevents accidental drags) */
    private readonly DRAG_THRESHOLD = 5;

    // ==================== Computed Properties ====================

    /**
     * Whether any days are currently selected.
     */
    readonly hasSelection = computed(() => this.selectedKeys().size > 0);

    /**
     * Number of selected days.
     */
    readonly selectionCount = computed(() => this.selectedKeys().size);

    /**
     * Weekday headers (S, M, T, W, T, F, S).
     */
    readonly weekdays = computed<CalendarWeekday[]>(() => {
        const firstDayOfWeek = this.dateAdapter.getFirstDayOfWeek();
        const narrowNames = this.dateAdapter.getDayOfWeekNames('narrow');
        const shortNames = this.dateAdapter.getDayOfWeekNames('short');
        const longNames = this.dateAdapter.getDayOfWeekNames('long');

        const weekdays: CalendarWeekday[] = longNames.map((long, i) => ({
            long,
            short: shortNames[i],
            narrow: narrowNames[i],
        }));

        // Rotate array to start from configured first day of week
        return [...weekdays.slice(firstDayOfWeek), ...weekdays.slice(0, firstDayOfWeek)];
    });

    /**
     * Label for the currently visible month (e.g., "JANUARY 2024").
     */
    readonly currentMonthLabel = computed(() => {
        const date = this.currentVisibleMonth();
        return this.dateAdapter
            .format(date, this.dateFormats.display.monthYearLabel)
            .toLocaleUpperCase();
    });

    /**
     * Today's date for highlighting.
     */
    readonly today = computed(() => this.dateAdapter.today());

    /**
     * Whether we're in "All Time" mode (infinite scrolling enabled).
     * True when no date range filter is active.
     */
    readonly isAllTimeMode = computed(() => {
        return this.dateRangeStart() === null || this.dateRangeEnd() === null;
    });

    /**
     * Whether we can navigate to the previous month.
     * In filtered mode, checks if previous month exists in the array.
     * In All Time mode, always true (infinite scroll will add more).
     */
    readonly canNavigatePrevious = computed(() => {
        if (this.isAllTimeMode()) return true;

        const current = this.currentVisibleMonth();
        const prev = this.dateAdapter.addCalendarMonths(current, -1);
        const prevKey = this.getMonthKey(prev);
        const blocks = this.monthBlocks();

        return blocks.some(m => m.monthKey === prevKey);
    });

    /**
     * Whether we can navigate to the next month.
     * In filtered mode, checks if next month exists in the array.
     * In All Time mode, always true (infinite scroll will add more).
     */
    readonly canNavigateNext = computed(() => {
        if (this.isAllTimeMode()) return true;

        const current = this.currentVisibleMonth();
        const next = this.dateAdapter.addCalendarMonths(current, 1);
        const nextKey = this.getMonthKey(next);
        const blocks = this.monthBlocks();

        return blocks.some(m => m.monthKey === nextKey);
    });

    /**
     * Track previous date range values for change detection.
     */
    private previousDateRangeKey: string | null = null;

    // ==================== Lifecycle ====================

    constructor() {
        // Watch for date range changes and rebuild months
        effect(() => {
            const start = this.dateRangeStart();
            const end = this.dateRangeEnd();

            // Create a key to detect actual changes (not just reference changes)
            const currentKey =
                start && end ? `${this.getMonthKey(start)}-${this.getMonthKey(end)}` : 'all-time';

            // Only react after initial setup is done
            if (this.isReady() && currentKey !== this.previousDateRangeKey) {
                this.previousDateRangeKey = currentKey;

                if (this.debugMode()) {
                    console.info('[LibGridCalendar] Date range changed:', {
                        start: start?.toISOString(),
                        end: end?.toISOString(),
                        currentKey,
                        isAllTimeMode: this.isAllTimeMode(),
                    });
                }

                // Rebuild months for new range
                this.rebuildMonthsForDateRange();
            }
        });

        // Report the month the grid has settled on. `currentVisibleMonth` is
        // the one month the component tracks — in fit mode that is literally
        // the whole viewport, and in scrolling mode it is the block the
        // header names — so both ends of the event describe it. Consumers
        // summarising "the visible month" need this; without it the output
        // was declared and never fired.
        let lastEmitted: string | null = null;
        effect(() => {
            const month = this.currentVisibleMonth();
            const key = this.getMonthKey(month);
            if (key === lastEmitted) return;
            lastEmitted = key;
            this.visibleRangeChange.emit({ startMonth: month, endMonth: month });
        });
    }

    ngAfterViewInit(): void {
        this.initializeMonths();
        this.setupScrollSubscription();
        this.setupResizeObserver();
        this.setupDragSelection();
        this.virtualViewport()?.elementRef.nativeElement.addEventListener('scroll', this.onViewportScroll, { passive: true });

        // Calculate accurate heights based on actual container width,
        // then scroll to initial date
        requestAnimationFrame(() => {
            this.calculateHeightsFromWidth();
            requestAnimationFrame(() => {
                this.scrollToInitialDate();
            });
        });
    }

    ngOnDestroy(): void {
        if (this.snapTimer) clearTimeout(this.snapTimer);
        this.virtualViewport()?.elementRef.nativeElement.removeEventListener('scroll', this.onViewportScroll);
        this.subscriptions.unsubscribe();
        this.resizeObserver?.disconnect();
        this.dayContextMenuRequests.complete();
    }

    // ==================== Public Methods ====================

    /**
     * Scroll to a specific date.
     * @param date The date to scroll to
     * @param behavior Scroll behavior
     * @param updateVisibleMonth Whether to update currentVisibleMonth (default true)
     * @returns true if scroll was successful, false if month not found
     */
    scrollToDate(
        date: Date,
        behavior: ScrollBehavior = 'smooth',
        updateVisibleMonth = true,
    ): boolean {
        const monthKey = this.getMonthKey(date);
        const blocks = this.monthBlocks();

        // Find the index of this month
        const index = blocks.findIndex(m => m.monthKey === monthKey);

        if (this.debugMode()) {
            console.info('[LibGridCalendar] scrollToDate', {
                date: date.toISOString(),
                monthKey,
                index,
                behavior,
            });
        }

        if (index >= 0) {
            const directive = this.virtualScrollDirective();
            if (directive) {
                directive.scrollToIndex(index, behavior);
            }
            if (updateVisibleMonth) {
                this.currentVisibleMonth.set(date);
            }
            return true;
        } else {
            if (this.debugMode()) {
                console.warn('[LibGridCalendar] Month not found in range:', monthKey);
            }
            return false;
        }
    }

    /**
     * Scroll to today's date.
     */
    scrollToToday(): void {
        this.scrollToDate(this.today());
    }

    /**
     * Navigate to previous month.
     */
    previousMonth(): void {
        if (!this.canNavigatePrevious()) return;

        const current = this.currentVisibleMonth();
        const prev = this.dateAdapter.addCalendarMonths(current, -1);

        // Update the visible month first, then scroll
        // (scroll will not update it again since we pass false)
        this.currentVisibleMonth.set(prev);
        this.scrollToDate(prev, 'smooth', false);
    }

    /**
     * Navigate to next month.
     */
    nextMonth(): void {
        if (!this.canNavigateNext()) return;

        const current = this.currentVisibleMonth();
        const next = this.dateAdapter.addCalendarMonths(current, 1);

        // Update the visible month first, then scroll
        // (scroll will not update it again since we pass false)
        this.currentVisibleMonth.set(next);
        this.scrollToDate(next, 'smooth', false);
    }

    // ==================== Template Helpers ====================

    /**
     * Get aggregated data for a day cell.
     */
    getDayData(cell: CalendarDayCell): CalendarDayData | undefined {
        return this.dayData().get(cell.dateKey);
    }

    /**
     * Check if a day has any data to display.
     */
    hasData(cell: CalendarDayCell): boolean {
        const data = this.getDayData(cell);
        return data !== undefined && data.count > 0;
    }

    /** The day holds at least one projected occurrence. */
    hasProjected(cell: CalendarDayCell): boolean {
        return (this.getDayData(cell)?.projectedCount ?? 0) > 0;
    }

    /**
     * Nothing on this day has settled — every occurrence is a projection, so
     * the whole cell may carry the projected treatment. A mixed day keeps its
     * settled ink and wears only the marker, because tinting a real amount
     * gold would be a lie about money that has already moved.
     */
    isFullyProjected(cell: CalendarDayCell): boolean {
        const data = this.getDayData(cell);
        if (!data || data.count === 0) return false;
        return (data.projectedCount ?? 0) >= data.count;
    }

    /** How many projected occurrences the day holds (0 when none). */
    projectedCount(cell: CalendarDayCell): number {
        return this.getDayData(cell)?.projectedCount ?? 0;
    }

    /**
     * Combined handler for day cell click/keydown.
     * Handles selection AND activation based on modifier keys.
     * When shift/ctrl/meta is pressed: only select, don't activate (no popover)
     * When no modifiers: select AND activate (open popover)
     */
    onDayCellInteraction(cell: CalendarDayCell, event: Event): void {
        if (cell.isEmpty) return;

        // Skip if this click follows a drag selection (selection was already handled)
        if (this.skipNextClick) {
            this.skipNextClick = false;
            return;
        }

        const modEvent = event as MouseEvent | KeyboardEvent;
        const hasModifier = modEvent.shiftKey || modEvent.ctrlKey || modEvent.metaKey;

        // Always handle selection
        this.onDaySelect(cell, event);

        // Only activate (open popover) when NO modifier keys are pressed
        if (!hasModifier) {
            this.onDayActivate(cell, event);
        }
    }

    /**
     * Handle day cell activation (click, Enter, Space).
     * This opens the popover/details panel.
     */
    onDayActivate(cell: CalendarDayCell, event: Event): void {
        if (cell.isEmpty) return;

        const element = (event.target as HTMLElement).closest('button') as HTMLElement;

        this.dayActivate.emit({
            date: cell.date,
            dateKey: cell.dateKey,
            event,
            element,
        });

        this.selectedDateChange.emit(cell.date);
    }

    /**
     * When the keyboard last opened a day's context menu. Shift+F10 and the
     * ContextMenu key are handled on keydown, and most browsers then ALSO
     * fire a `contextmenu` event for the same press (on keyup, on Windows) —
     * which would open the menu a second time on top of the first.
     */
    private lastKeyboardContextMenuAt = 0;

    /** Right-click on a day: the menu belongs at the pointer. */
    onDayContextMenu(cell: CalendarDayCell, event: MouseEvent): void {
        if (cell.isEmpty || !this.hasContextMenuListener()) return;
        event.preventDefault();
        if (Date.now() - this.lastKeyboardContextMenuAt < KEYBOARD_CONTEXT_MENU_ECHO_MS) return;
        // A keyboard-generated `contextmenu` (a browser that fires it without
        // the keydown reaching us first) has no pointer position worth using.
        const fromPointer = event.button === 2 || event.clientX !== 0 || event.clientY !== 0;
        this.emitContextMenu(cell, event, fromPointer ? { x: event.clientX, y: event.clientY } : null);
    }

    /** Shift+F10 or the ContextMenu key on a focused day. */
    onDayKeydown(cell: CalendarDayCell, event: KeyboardEvent): void {
        if (cell.isEmpty) return;
        const asksForMenu = event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey);
        if (!asksForMenu || !this.hasContextMenuListener()) return;
        event.preventDefault();
        event.stopPropagation();
        this.lastKeyboardContextMenuAt = Date.now();
        this.emitContextMenu(cell, event, null);
    }

    private emitContextMenu(
        cell: CalendarDayCell,
        event: MouseEvent | KeyboardEvent,
        point: { x: number; y: number } | null,
    ): void {
        const element = (event.target as HTMLElement).closest('button') as HTMLElement;
        this.dayContextMenuRequests.next({
            date: cell.date,
            dateKey: cell.dateKey,
            element,
            point,
            event,
        });
    }

    private hasContextMenuListener(): boolean {
        return this.dayContextMenuRequests.observed;
    }

    /**
     * Handle keyboard navigation at month boundaries.
     */
    onGridKeydown(event: KeyboardEvent, monthBlock: CalendarMonthBlock): void {
        // Handle arrow key navigation across months
        const target = event.target as HTMLElement;
        const dayAttr = target.getAttribute('data-day');
        if (!dayAttr) return;

        const day = Number(dayAttr);
        const daysInMonth = this.dateAdapter.getNumDaysInMonth(monthBlock.date);

        const isFirstWeek = day <= 7;
        const isLastWeek = day > daysInMonth - 7;

        if (event.key === 'ArrowUp' && isFirstWeek) {
            this.focusDayInPreviousMonth(monthBlock, day, event);
        } else if (event.key === 'ArrowDown' && isLastWeek) {
            this.focusDayInNextMonth(monthBlock, day, event);
        } else if (event.key === 'ArrowLeft' && day === 1) {
            this.focusLastDayOfPreviousMonth(monthBlock, event);
        } else if (event.key === 'ArrowRight' && day === daysInMonth) {
            this.focusFirstDayOfNextMonth(monthBlock, event);
        }
    }

    /**
     * Track function for month blocks.
     */
    trackMonth(_index: number, month: CalendarMonthBlock): string {
        return month.monthKey;
    }

    /**
     * Track function for weeks.
     */
    trackWeek(index: number, _week: CalendarDayCell[]): number {
        return index;
    }

    /**
     * Track function for day cells.
     */
    trackDay(_index: number, cell: CalendarDayCell): string {
        return cell.dateKey;
    }

    /**
     * Check if a day is the selected date (single selection mode).
     */
    isSelectedDay(cell: CalendarDayCell): boolean {
        const selected = this.selectedDate();
        if (!selected || cell.isEmpty) return false;
        return this.dateAdapter.compareDate(cell.date, selected) === 0;
    }

    /**
     * Check if a day is in the selected keys set (multi selection mode).
     */
    isDaySelected(cell: CalendarDayCell): boolean {
        if (cell.isEmpty) return false;
        return this.selectedKeys().has(cell.dateKey);
    }

    /**
     * Check if a day should show indeterminate checkbox state.
     * This is true when some but not all transactions on the day are selected.
     */
    isDayIndeterminate(cell: CalendarDayCell): boolean {
        if (cell.isEmpty) return false;
        return this.indeterminateKeys().has(cell.dateKey);
    }

    /**
     * Handle day selection with modifiers (ctrl/shift/meta).
     */
    onDaySelect(cell: CalendarDayCell, event: Event): void {
        if (cell.isEmpty) return;

        const mode = this.selectionMode();
        if (mode === 'none') return;

        // Cast to access modifier keys (works for both MouseEvent and KeyboardEvent)
        const modEvent = event as MouseEvent | KeyboardEvent;
        const dateKey = cell.dateKey;
        const keys = this.selectedKeys();
        const isShift = modEvent.shiftKey;
        const isCtrlOrMeta = modEvent.ctrlKey || modEvent.metaKey;

        let newKeys: Set<string>;

        if (mode === 'single') {
            // Single mode: just select this day
            newKeys = new Set([dateKey]);
            this.selectionAnchor = dateKey;
        } else {
            // Multi mode
            if (isShift && this.selectionAnchor) {
                // Shift+click: range selection from anchor to current
                const range = this.getDateKeyRange(this.selectionAnchor, dateKey);
                if (isCtrlOrMeta) {
                    // Shift+Ctrl: add range to existing selection
                    newKeys = new Set(keys);
                    range.forEach(k => newKeys.add(k));
                } else {
                    // Shift only: replace selection with range
                    newKeys = new Set(range);
                }
            } else if (isCtrlOrMeta) {
                // Ctrl/Cmd+click: toggle single day
                newKeys = new Set(keys);
                if (newKeys.has(dateKey)) {
                    newKeys.delete(dateKey);
                } else {
                    newKeys.add(dateKey);
                }
                this.selectionAnchor = dateKey;
            } else {
                // Regular click: select only this day
                newKeys = new Set([dateKey]);
                this.selectionAnchor = dateKey;
            }
        }

        this.selectedKeys.set(newKeys);
        this.selectionChange.emit(newKeys);
    }

    /**
     * Handle checkbox change in multi-select mode.
     */
    onCheckboxChange(cell: CalendarDayCell, event: Event): void {
        event.stopPropagation();
        if (cell.isEmpty) return;

        const dateKey = cell.dateKey;
        const keys = this.selectedKeys();
        const newKeys = new Set(keys);

        if (newKeys.has(dateKey)) {
            newKeys.delete(dateKey);
        } else {
            newKeys.add(dateKey);
        }

        this.selectedKeys.set(newKeys);
        this.selectionAnchor = dateKey;
        this.selectionChange.emit(newKeys);
    }

    /**
     * Clear all selections.
     */
    clearSelection(): void {
        this.selectedKeys.set(new Set());
        this.selectionAnchor = null;
    }

    /**
     * Select all days with data in the current view.
     */
    selectAllWithData(): void {
        const dayDataMap = this.dayData();
        const keysWithData = new Set<string>();

        dayDataMap.forEach((data, key) => {
            if (data.count > 0) {
                keysWithData.add(key);
            }
        });

        this.selectedKeys.set(keysWithData);
    }

    // ==================== Private Methods ====================

    /**
     * Get all date keys in a range between two dates (inclusive).
     */
    private getDateKeyRange(startKey: string, endKey: string): string[] {
        const startDate = this.parseDateKey(startKey);
        const endDate = this.parseDateKey(endKey);

        if (!startDate || !endDate) return [startKey];

        // Ensure start is before end
        const [from, to] = startDate <= endDate ? [startDate, endDate] : [endDate, startDate];

        const keys: string[] = [];
        const current = new Date(from);

        while (current <= to) {
            keys.push(this.getDateKey(current));
            current.setDate(current.getDate() + 1);
        }

        return keys;
    }

    /**
     * Parse a date key (YYYY-MM-DD) into a Date object.
     */
    private parseDateKey(key: string): Date | null {
        const parts = key.split('-');
        if (parts.length !== 3) return null;

        const year = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10) - 1; // Month is 0-indexed
        const day = parseInt(parts[2], 10);

        return new Date(year, month, day);
    }

    /**
     * Initialize the month blocks array.
     * If date range is set, only shows months within that range + buffer.
     * If "All Time" mode, shows months centered on initial date with infinite scroll.
     */
    private initializeMonths(): void {
        const rangeStart = this.dateRangeStart();
        const rangeEnd = this.dateRangeEnd();

        // Store initial date range key
        this.previousDateRangeKey =
            rangeStart && rangeEnd
                ? `${this.getMonthKey(rangeStart)}-${this.getMonthKey(rangeEnd)}`
                : 'all-time';

        if (rangeStart && rangeEnd) {
            // Filtered mode: only show months in range + buffer
            this.initializeMonthsForRange(rangeStart, rangeEnd);
        } else {
            // All Time mode: infinite scrolling
            this.initializeMonthsAllTime();
        }
    }

    /**
     * Initialize months for a specific date range (filtered mode).
     */
    private initializeMonthsForRange(rangeStart: Date, rangeEnd: Date): void {
        const buffer = this.bufferMonths();
        const months: CalendarMonthBlock[] = [];

        // Get the first day of the start month and last day of end month
        const startMonth = this.dateAdapter.createDate(
            this.dateAdapter.getYear(rangeStart),
            this.dateAdapter.getMonth(rangeStart),
            1,
        );
        const endMonth = this.dateAdapter.createDate(
            this.dateAdapter.getYear(rangeEnd),
            this.dateAdapter.getMonth(rangeEnd),
            1,
        );

        // Calculate total months in range
        let current = startMonth;
        const rangeMonthKeys = new Set<string>();
        while (this.dateAdapter.compareDate(current, endMonth) <= 0) {
            rangeMonthKeys.add(this.getMonthKey(current));
            current = this.dateAdapter.addCalendarMonths(current, 1);
        }

        // Add buffer months before
        const bufferStart = this.dateAdapter.addCalendarMonths(startMonth, -buffer);

        // Generate all months (buffer + range + buffer)
        current = bufferStart;
        const bufferEnd = this.dateAdapter.addCalendarMonths(endMonth, buffer);

        while (this.dateAdapter.compareDate(current, bufferEnd) <= 0) {
            const monthKey = this.getMonthKey(current);
            const isBuffer = !rangeMonthKeys.has(monthKey);
            months.push(this.createMonthBlock(current, isBuffer));
            current = this.dateAdapter.addCalendarMonths(current, 1);
        }

        this.monthBlocks.set(months);
        this.currentVisibleMonth.set(startMonth);

        if (this.debugMode()) {
            console.info('[LibGridCalendar] initializeMonthsForRange', {
                rangeStart: rangeStart.toISOString(),
                rangeEnd: rangeEnd.toISOString(),
                buffer,
                totalMonths: months.length,
                rangeMonths: rangeMonthKeys.size,
                bufferMonths: months.length - rangeMonthKeys.size,
            });
        }
    }

    /**
     * Initialize months for "All Time" mode (infinite scrolling).
     */
    private initializeMonthsAllTime(): void {
        const centerDate = this.initialDate() ?? this.today();
        const months: CalendarMonthBlock[] = [];

        // Generate months from -MONTHS_RANGE to +MONTHS_RANGE centered on the target date
        for (let i = -MONTHS_RANGE; i <= MONTHS_RANGE; i++) {
            const monthDate = this.dateAdapter.addCalendarMonths(centerDate, i);
            months.push(this.createMonthBlock(monthDate, false));
        }

        this.monthBlocks.set(months);
        this.currentVisibleMonth.set(centerDate);

        if (this.debugMode()) {
            console.info('[LibGridCalendar] initializeMonthsAllTime', {
                centerDate: centerDate.toISOString(),
                centerMonthKey: this.getMonthKey(centerDate),
                centerIndex: MONTHS_RANGE,
                totalMonths: months.length,
            });
        }
    }

    /**
     * Rebuild months when the date range filter changes.
     * Scrolls to the start of the new range.
     */
    private rebuildMonthsForDateRange(): void {
        const rangeStart = this.dateRangeStart();
        const rangeEnd = this.dateRangeEnd();

        if (rangeStart && rangeEnd) {
            this.initializeMonthsForRange(rangeStart, rangeEnd);

            // Scroll to the first month in the range (index = bufferMonths)
            requestAnimationFrame(() => {
                this.calculateHeightsFromWidth();
                requestAnimationFrame(() => {
                    const directive = this.virtualScrollDirective();
                    if (directive) {
                        const targetIndex = this.bufferMonths();
                        directive.scrollToIndex(targetIndex, 'auto');

                        // Update visible month
                        const startMonth = this.dateAdapter.createDate(
                            this.dateAdapter.getYear(rangeStart),
                            this.dateAdapter.getMonth(rangeStart),
                            1,
                        );
                        this.currentVisibleMonth.set(startMonth);
                    }
                });
            });
        } else {
            // Switching to All Time mode
            this.initializeMonthsAllTime();

            // Scroll to center (today or initial date)
            requestAnimationFrame(() => {
                this.calculateHeightsFromWidth();
                requestAnimationFrame(() => {
                    const directive = this.virtualScrollDirective();
                    if (directive) {
                        directive.scrollToIndex(MONTHS_RANGE, 'auto');
                    }
                });
            });
        }
    }

    /**
     * Setup subscription to the virtual scroll's scrolledIndexChange.
     */
    private setupScrollSubscription(): void {
        const viewport = this.virtualViewport();
        if (!viewport) return;

        // Subscribe to scroll index changes to update visible month header
        this.subscriptions.add(
            viewport.scrolledIndexChange.subscribe(emitted => {
                const blocks = this.monthBlocks();
                // Fit mode: every block is one viewport (or a floored bit
                // more), so the month on screen is a division, not the
                // strategy's hysteresis — which is tuned for free scrolling
                // and, at the exact edges the snap lands on, could hold the
                // label one month behind the grid. Midpoint form so it stays
                // right when the readable floor makes blocks outgrow the
                // viewport.
                const block = this.fitMonth() ? this.fitBlockHeight() : 0;
                const index = block
                    ? Math.max(
                          0,
                          Math.min(
                              blocks.length - 1,
                              Math.floor(
                                  (viewport.measureScrollOffset() + viewport.getViewportSize() / 2) /
                                      block,
                              ),
                          ),
                      )
                    : emitted;
                if (index >= 0 && index < blocks.length) {
                    const visibleMonth = blocks[index];
                    this.currentVisibleMonth.set(visibleMonth.date);

                    if (this.debugMode()) {
                        console.info('[LibGridCalendar] scrolledIndexChange', {
                            index,
                            monthKey: visibleMonth.monthKey,
                            totalMonths: blocks.length,
                        });
                    }

                    // Only enable infinite scroll in "All Time" mode and after initial scroll is complete
                    if (this.isReady() && this.isAllTimeMode()) {
                        // Check for infinite scroll - prepend months if near start
                        if (index < INFINITE_SCROLL_THRESHOLD) {
                            this.prependMonths();
                        }

                        // Check for infinite scroll - append months if near end
                        if (index >= blocks.length - INFINITE_SCROLL_THRESHOLD) {
                            this.appendMonths();
                        }
                    }
                }
            }),
        );
    }

    /**
     * Prepend months to the beginning of the list (for infinite scroll).
     */
    private prependMonths(): void {
        // Prevent multiple concurrent operations
        if (this.isLoadingMoreMonths) return;
        this.isLoadingMoreMonths = true;

        const blocks = this.monthBlocks();
        if (blocks.length === 0) {
            this.isLoadingMoreMonths = false;
            return;
        }

        const firstMonth = blocks[0];
        const newMonths: CalendarMonthBlock[] = [];

        // Generate months before the first month
        for (let i = MONTHS_TO_ADD; i >= 1; i--) {
            const monthDate = this.dateAdapter.addCalendarMonths(firstMonth.date, -i);
            newMonths.push(this.createMonthBlock(monthDate));
        }

        if (this.debugMode()) {
            console.info('[LibGridCalendar] prependMonths', {
                count: newMonths.length,
                firstNew: newMonths[0]?.monthKey,
                lastNew: newMonths[newMonths.length - 1]?.monthKey,
            });
        }

        // Update the month blocks with prepended months
        const updatedBlocks = [...newMonths, ...blocks];
        this.monthBlocks.set(updatedBlocks);

        // Adjust scroll position to account for the new content
        const directive = this.virtualScrollDirective();
        if (directive) {
            // We need to adjust the scroll index by the number of months we added
            // This keeps the user viewing the same month
            const currentIndex = directive.getVisibleMonthIndex();
            const newIndex = currentIndex + MONTHS_TO_ADD;

            // Use requestAnimationFrame to let the DOM update first
            requestAnimationFrame(() => {
                directive.scrollToIndex(newIndex, 'auto');
                // Reset flag after scroll completes
                requestAnimationFrame(() => {
                    this.isLoadingMoreMonths = false;
                });
            });
        } else {
            this.isLoadingMoreMonths = false;
        }
    }

    /**
     * Append months to the end of the list (for infinite scroll).
     */
    private appendMonths(): void {
        // Prevent multiple concurrent operations
        if (this.isLoadingMoreMonths) return;
        this.isLoadingMoreMonths = true;

        const blocks = this.monthBlocks();
        if (blocks.length === 0) {
            this.isLoadingMoreMonths = false;
            return;
        }

        const lastMonth = blocks[blocks.length - 1];
        const newMonths: CalendarMonthBlock[] = [];

        // Generate months after the last month
        for (let i = 1; i <= MONTHS_TO_ADD; i++) {
            const monthDate = this.dateAdapter.addCalendarMonths(lastMonth.date, i);
            newMonths.push(this.createMonthBlock(monthDate));
        }

        if (this.debugMode()) {
            console.info('[LibGridCalendar] appendMonths', {
                count: newMonths.length,
                firstNew: newMonths[0]?.monthKey,
                lastNew: newMonths[newMonths.length - 1]?.monthKey,
            });
        }

        // Update the month blocks with appended months
        const updatedBlocks = [...blocks, ...newMonths];
        this.monthBlocks.set(updatedBlocks);

        // Reset flag after a short delay
        requestAnimationFrame(() => {
            this.isLoadingMoreMonths = false;
        });
    }

    /**
     * Setup ResizeObserver to recalculate heights when calendar resizes.
     * Cell heights change with width due to aspect-ratio: 1.
     */
    private setupResizeObserver(): void {
        const viewport = this.virtualViewport();
        if (!viewport) return;

        let lastWidth = 0;
        let lastHeight = 0;

        this.resizeObserver = new ResizeObserver(entries => {
            const entry = entries[0];

            const currentWidth = entry.contentRect.width;
            const currentHeight = entry.contentRect.height;

            // Only recalculate if width changed significantly (more than 10px);
            // in fit mode the height is what sets the rows, so it counts too.
            const heightChanged = this.fitMonth() && Math.abs(currentHeight - lastHeight) > 2;
            if (Math.abs(currentWidth - lastWidth) > 10 || heightChanged) {
                lastWidth = currentWidth;
                lastHeight = currentHeight;

                if (this.debugMode()) {
                    console.info('[LibGridCalendar] resize detected, recalculating heights', {
                        width: currentWidth,
                    });
                }

                this.calculateHeightsFromWidth();
            }
        });

        this.resizeObserver.observe(viewport.getElementRef().nativeElement);
    }

    /**
     * Setup drag selection event listeners.
     * Allows users to click and drag across calendar cells to select multiple days.
     *
     * Key design: We use a movement threshold (DRAG_THRESHOLD pixels) before
     * activating drag selection. This allows normal clicks and modifier-clicks
     * to work, while still enabling drag-to-select when the user moves the pointer.
     */
    private setupDragSelection(): void {
        const hostElement = this.elementRef.nativeElement;

        // POINTERDOWN: Record start position for potential drag.
        // We DON'T capture the pointer yet - let the event continue normally.
        // Drag only activates after moving beyond DRAG_THRESHOLD pixels.
        hostElement.addEventListener(
            'pointerdown',
            (event: PointerEvent) => {
                // Only handle left click in multi-select mode without modifier keys
                if (event.button !== 0 || this.selectionMode() !== 'multi') return;
                // Let Shift+click and Ctrl+click be handled by normal click handler
                if (event.shiftKey || event.ctrlKey || event.metaKey) return;

                // Don't start drag if clicking on checkbox
                const target = event.target as HTMLElement;
                if (target.closest('lib-checkbox')) return;

                // Find the day button under the pointer
                const dayButton = target.closest(
                    'button[data-date-key]',
                ) as HTMLButtonElement | null;
                if (!dayButton || dayButton.disabled) return;

                const dateKey = dayButton.getAttribute('data-date-key');
                if (!dateKey) return;

                // Record start position - DON'T capture pointer yet
                this.isDragSelecting = true;
                this.dragStartDateKey = dateKey;
                this.dragStartPosition = { x: event.clientX, y: event.clientY };
                this.hasDragged = false;

                // DON'T capture pointer here - wait until threshold is exceeded
            },
            { capture: true },
        );

        // POINTERMOVE: Activate drag selection after moving beyond threshold.
        hostElement.addEventListener(
            'pointermove',
            (event: PointerEvent) => {
                if (!this.isDragSelecting || !this.dragStartDateKey || !this.dragStartPosition) {
                    return;
                }
                if (event.buttons === 0) return;

                // Check if we've moved beyond threshold
                const dx = event.clientX - this.dragStartPosition.x;
                const dy = event.clientY - this.dragStartPosition.y;
                const distance = Math.sqrt(dx * dx + dy * dy);

                // If not yet past threshold, don't activate drag
                if (distance < this.DRAG_THRESHOLD && !this.hasDragged) {
                    return;
                }

                // First time past threshold - capture pointer
                if (!this.hasDragged) {
                    hostElement.setPointerCapture(event.pointerId);
                }

                const elementUnderPointer = document.elementFromPoint(event.clientX, event.clientY);

                const dayButton = elementUnderPointer?.closest(
                    'button[data-date-key]',
                ) as HTMLButtonElement | null;

                if (dayButton && !dayButton.disabled) {
                    const dateKey = dayButton.getAttribute('data-date-key');
                    if (dateKey) {
                        // Mark as dragged and update selection
                        this.hasDragged = true;
                        // Set anchor on first drag movement
                        this.selectionAnchor ??= this.dragStartDateKey;
                        // Select range from start to current
                        const range = this.getDateKeyRange(this.dragStartDateKey, dateKey);
                        this.selectedKeys.set(new Set(range));
                    }
                }
            },
            { capture: true },
        );

        // POINTERUP: Only emit and skip click if we actually dragged past threshold.
        hostElement.addEventListener(
            'pointerup',
            (event: PointerEvent) => {
                if (this.isDragSelecting) {
                    if (hostElement.hasPointerCapture(event.pointerId)) {
                        hostElement.releasePointerCapture(event.pointerId);
                    }

                    // Only emit and skip click if we actually dragged past threshold
                    if (this.hasDragged) {
                        const selectedKeys = this.selectedKeys();
                        if (selectedKeys.size > 0) {
                            this.selectionChange.emit(selectedKeys);
                        }
                        // Skip the click that follows - we already handled selection
                        this.skipNextClick = true;
                    }
                    // If we didn't drag past threshold, let normal click handler work

                    // Reset drag state
                    this.isDragSelecting = false;
                    this.dragStartDateKey = null;
                    this.dragStartPosition = null;
                    this.hasDragged = false;
                }
            },
            { capture: true },
        );

        // POINTERCANCEL: Clean up drag state.
        hostElement.addEventListener(
            'pointercancel',
            (event: PointerEvent) => {
                if (this.isDragSelecting) {
                    if (hostElement.hasPointerCapture(event.pointerId)) {
                        hostElement.releasePointerCapture(event.pointerId);
                    }
                    this.isDragSelecting = false;
                    this.dragStartDateKey = null;
                    this.dragStartPosition = null;
                    this.hasDragged = false;
                }
            },
            { capture: true },
        );
    }

    /**
     * Calculate height configuration based on actual container width.
     * This gives accurate height estimates for virtual scrolling.
     */
    private calculateHeightsFromWidth(): void {
        const viewport = this.virtualViewport();
        const directive = this.virtualScrollDirective();
        if (!viewport || !directive) return;

        const element = viewport.getElementRef().nativeElement;

        if (this.fitMonth()) {
            // Fit mode: the block is the viewport, rows are whatever is left
            // under the header. The strategy gets a fixed block height so its
            // estimates are exact, and a nominal row height for the record.
            const viewportHeight = Math.max(0, Math.floor(element.clientHeight));

            // The readable floor. On viewports from 64rem up, rows never drop
            // below what one net line needs at the label-large amount floor
            // (FIT_TINY_ROW_REM, worst case six weeks). If the surrounding
            // height budget squeezes harder than that, the month block keeps
            // the floor and overflows the viewport — the calendar scrolls a
            // little rather than shrinking the money into illegibility, and
            // snapToMonth stands down for the same reason. Narrow viewports
            // keep the exact fit and degrade via the compact/tiny rungs.
            const rootPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
            this.rootFontPx.set(rootPx);
            let blockHeight = viewportHeight;
            if (viewportHeight > 0 && window.matchMedia(READABLE_FLOOR_MIN_WIDTH).matches) {
                // Inverse of fitRowHeight: header + slack + 6 rows at the floor.
                const minBlock = Math.ceil(
                    this.monthHeaderHeight() + 6 + 6 * FIT_TINY_ROW_REM * rootPx,
                );
                blockHeight = Math.max(viewportHeight, minBlock);
            }

            this.fitBlockHeight.set(blockHeight);
            directive.updateConfig({
                fixedMonthHeight: blockHeight || undefined,
                weekRowHeight: Math.max(24, Math.floor((blockHeight - this.monthHeaderHeight()) / 6)),
                monthPadding: 0,
            });
            return;
        }

        // Get the actual width available for content (minus scrollbar)
        const scrollbarWidth = 8; // --calendar-scrollbar-width
        const containerWidth = element.clientWidth - scrollbarWidth;

        // CSS values: --spacing-md = 1rem = 16px, --spacing-sm = 0.5rem = 8px
        const leftPadding = 16;
        const rightPadding = 8;
        const cellGap = 2;

        directive.calculateHeightFromWidth(containerWidth, leftPadding, rightPadding, cellGap);
    }

    /**
     * Create a month block for a given date.
     * @param date The first day of the month
     * @param isBuffer Whether this is a buffer month (disabled, non-interactive)
     */
    private createMonthBlock(date: Date, isBuffer = false): CalendarMonthBlock {
        const firstOfMonth = this.dateAdapter.createDate(
            this.dateAdapter.getYear(date),
            this.dateAdapter.getMonth(date),
            1,
        );

        const month = this.dateAdapter.getMonth(firstOfMonth);
        const year = this.dateAdapter.getYear(firstOfMonth);
        const daysInMonth = this.dateAdapter.getNumDaysInMonth(firstOfMonth);
        const firstDayOfWeek = this.dateAdapter.getFirstDayOfWeek();
        const firstDayOffset =
            (DAYS_PER_WEEK + this.dateAdapter.getDayOfWeek(firstOfMonth) - firstDayOfWeek) %
            DAYS_PER_WEEK;

        const weeks: CalendarDayCell[][] = [];
        let currentWeek: CalendarDayCell[] = [];

        // Add empty cells for days before the first of the month
        const prevMonth = this.dateAdapter.addCalendarMonths(firstOfMonth, -1);
        const daysInPrevMonth = this.dateAdapter.getNumDaysInMonth(prevMonth);

        for (let i = 0; i < firstDayOffset; i++) {
            const dayNum = daysInPrevMonth - firstDayOffset + i + 1;
            const prevDate = this.dateAdapter.createDate(
                this.dateAdapter.getYear(prevMonth),
                this.dateAdapter.getMonth(prevMonth),
                dayNum,
            );
            currentWeek.push(this.createDayCell(prevDate, true, false));
        }

        // Add days of the current month
        for (let day = 1; day <= daysInMonth; day++) {
            const cellDate = this.dateAdapter.createDate(year, month, day);
            currentWeek.push(this.createDayCell(cellDate, false, false));

            if (currentWeek.length === DAYS_PER_WEEK) {
                weeks.push(currentWeek);
                currentWeek = [];
            }
        }

        // Add empty cells for days after the last of the month
        if (currentWeek.length > 0) {
            const nextMonth = this.dateAdapter.addCalendarMonths(firstOfMonth, 1);
            let nextDay = 1;
            while (currentWeek.length < DAYS_PER_WEEK) {
                const nextDate = this.dateAdapter.createDate(
                    this.dateAdapter.getYear(nextMonth),
                    this.dateAdapter.getMonth(nextMonth),
                    nextDay++,
                );
                currentWeek.push(this.createDayCell(nextDate, false, true));
            }
            weeks.push(currentWeek);
        }

        return {
            date: firstOfMonth,
            month,
            year,
            monthKey: this.getMonthKey(firstOfMonth),
            label: this.dateAdapter.format(firstOfMonth, this.dateFormats.display.monthYearLabel),
            shortLabel: this.dateAdapter.format(
                firstOfMonth,
                this.dateFormats.display.monthYearA11yLabel,
            ),
            weeks,
            isBuffer,
        };
    }

    /**
     * Create a day cell for a given date.
     */
    private createDayCell(
        date: Date,
        isPreviousMonth: boolean,
        isNextMonth: boolean,
    ): CalendarDayCell {
        const today = this.today();
        const isEmpty = isPreviousMonth || isNextMonth;

        return {
            date,
            day: this.dateAdapter.getDate(date),
            month: this.dateAdapter.getMonth(date),
            year: this.dateAdapter.getYear(date),
            isToday: this.dateAdapter.compareDate(date, today) === 0,
            isSelected: false,
            isEmpty,
            isPreviousMonth,
            isNextMonth,
            ariaLabel: this.dateAdapter.format(date, this.dateFormats.display.dateA11yLabel),
            dateKey: this.getDateKey(date),
        };
    }

    /**
     * Get a unique key for a date (YYYY-MM-DD format).
     */
    private getDateKey(date: Date): string {
        const year = this.dateAdapter.getYear(date);
        const month = String(this.dateAdapter.getMonth(date) + 1).padStart(2, '0');
        const day = String(this.dateAdapter.getDate(date)).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    /**
     * Get a unique key for a month (YYYY-MM format).
     */
    private getMonthKey(date: Date): string {
        const year = this.dateAdapter.getYear(date);
        const month = String(this.dateAdapter.getMonth(date) + 1).padStart(2, '0');
        return `${year}-${month}`;
    }

    /**
     * Scroll to the initial date on component mount.
     * In filtered mode: scrolls to the first non-buffer month (index = bufferMonths)
     * In All Time mode: scrolls to center (index = MONTHS_RANGE)
     */
    private scrollToInitialDate(): void {
        const rangeStart = this.dateRangeStart();
        const rangeEnd = this.dateRangeEnd();
        const isFiltered = rangeStart !== null && rangeEnd !== null;

        // Determine target index based on mode
        let targetIndex: number;
        let targetDate: Date;

        if (isFiltered) {
            // Filtered mode: scroll to first non-buffer month
            targetIndex = this.bufferMonths();
            targetDate = this.dateAdapter.createDate(
                this.dateAdapter.getYear(rangeStart),
                this.dateAdapter.getMonth(rangeStart),
                1,
            );
        } else {
            // All Time mode: scroll to center
            targetIndex = MONTHS_RANGE;
            targetDate = this.initialDate() ?? this.today();
        }

        const monthKey = this.getMonthKey(targetDate);

        // Set the current visible month immediately
        this.currentVisibleMonth.set(targetDate);

        if (this.debugMode()) {
            console.info('[LibGridCalendar] scrollToInitialDate', {
                targetDate: targetDate.toISOString(),
                monthKey,
                targetIndex,
                isFiltered,
                totalMonths: this.monthBlocks().length,
            });
        }

        const directive = this.virtualScrollDirective();
        if (directive) {
            // Use 'auto' behavior for initial scroll (instant)
            directive.scrollToIndex(targetIndex, 'auto');

            // After heights are measured, do a second scroll to correct any offset drift
            // This handles the case where actual heights differ slightly from estimates
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    directive.scrollToIndex(targetIndex, 'auto');
                    // Mark as ready after position is stabilized
                    this.isReady.set(true);
                });
            });
        } else {
            this.isReady.set(true);
        }
    }

    /**
     * Focus a day in the previous month during keyboard navigation.
     */
    private focusDayInPreviousMonth(
        currentMonth: CalendarMonthBlock,
        currentDay: number,
        event: KeyboardEvent,
    ): void {
        const prevMonthDate = this.dateAdapter.addCalendarMonths(currentMonth.date, -1);
        const prevMonthKey = this.getMonthKey(prevMonthDate);

        const viewport = this.virtualViewport();
        if (!viewport) return;

        const container = viewport.getElementRef().nativeElement;
        let prevMonthElement = container.querySelector(`[data-month-key="${prevMonthKey}"]`);

        // If the previous month isn't rendered, scroll to it first
        if (!prevMonthElement) {
            this.scrollToDate(prevMonthDate, 'auto');
            // Wait for render then try again
            requestAnimationFrame(() => {
                prevMonthElement = container.querySelector(`[data-month-key="${prevMonthKey}"]`);
                if (prevMonthElement) {
                    this.focusDayInElement(prevMonthElement, prevMonthDate, currentDay, event);
                }
            });
            return;
        }

        this.focusDayInElement(prevMonthElement, prevMonthDate, currentDay, event);
    }

    /**
     * Focus a day in the next month during keyboard navigation.
     */
    private focusDayInNextMonth(
        currentMonth: CalendarMonthBlock,
        currentDay: number,
        event: KeyboardEvent,
    ): void {
        const nextMonthDate = this.dateAdapter.addCalendarMonths(currentMonth.date, 1);
        const nextMonthKey = this.getMonthKey(nextMonthDate);

        const viewport = this.virtualViewport();
        if (!viewport) return;

        const container = viewport.getElementRef().nativeElement;
        let nextMonthElement = container.querySelector(`[data-month-key="${nextMonthKey}"]`);

        // If the next month isn't rendered, scroll to it first
        if (!nextMonthElement) {
            this.scrollToDate(nextMonthDate, 'auto');
            requestAnimationFrame(() => {
                nextMonthElement = container.querySelector(`[data-month-key="${nextMonthKey}"]`);
                if (nextMonthElement) {
                    const daysInCurrentMonth = this.dateAdapter.getNumDaysInMonth(
                        currentMonth.date,
                    );
                    const daysFromEnd = daysInCurrentMonth - currentDay;
                    const targetDay = Math.min(7, 7 - daysFromEnd);
                    const targetButton = nextMonthElement.querySelector(
                        `button[data-day="${targetDay}"]`,
                    ) as HTMLElement | null;
                    if (targetButton) {
                        event.preventDefault();
                        targetButton.focus();
                    }
                }
            });
            return;
        }

        const daysInCurrentMonth = this.dateAdapter.getNumDaysInMonth(currentMonth.date);
        const daysFromEnd = daysInCurrentMonth - currentDay;
        const targetDay = Math.min(7, 7 - daysFromEnd);

        const targetButton = nextMonthElement.querySelector(
            `button[data-day="${targetDay}"]`,
        ) as HTMLElement | null;
        if (targetButton) {
            event.preventDefault();
            targetButton.focus();
        }
    }

    /**
     * Helper to focus a day in a month element.
     */
    private focusDayInElement(
        monthElement: Element,
        monthDate: Date,
        fromDay: number,
        event: KeyboardEvent,
    ): void {
        const daysInMonth = this.dateAdapter.getNumDaysInMonth(monthDate);
        const targetDay = Math.max(1, daysInMonth - (7 - fromDay));

        const targetButton = monthElement.querySelector(
            `button[data-day="${targetDay}"]`,
        ) as HTMLElement | null;
        if (targetButton) {
            event.preventDefault();
            targetButton.focus();
        }
    }

    /**
     * Focus the last day of the previous month.
     */
    private focusLastDayOfPreviousMonth(
        currentMonth: CalendarMonthBlock,
        event: KeyboardEvent,
    ): void {
        const prevMonthDate = this.dateAdapter.addCalendarMonths(currentMonth.date, -1);
        const prevMonthKey = this.getMonthKey(prevMonthDate);

        const viewport = this.virtualViewport();
        if (!viewport) return;

        const container = viewport.getElementRef().nativeElement;
        let prevMonthElement = container.querySelector(`[data-month-key="${prevMonthKey}"]`);

        if (!prevMonthElement) {
            this.scrollToDate(prevMonthDate, 'auto');
            requestAnimationFrame(() => {
                prevMonthElement = container.querySelector(`[data-month-key="${prevMonthKey}"]`);
                if (prevMonthElement) {
                    const daysInPrevMonth = this.dateAdapter.getNumDaysInMonth(prevMonthDate);
                    const targetButton = prevMonthElement.querySelector(
                        `button[data-day="${daysInPrevMonth}"]`,
                    ) as HTMLElement | null;
                    if (targetButton) {
                        event.preventDefault();
                        targetButton.focus();
                    }
                }
            });
            return;
        }

        const daysInPrevMonth = this.dateAdapter.getNumDaysInMonth(prevMonthDate);
        const targetButton = prevMonthElement.querySelector(
            `button[data-day="${daysInPrevMonth}"]`,
        ) as HTMLElement | null;
        if (targetButton) {
            event.preventDefault();
            targetButton.focus();
        }
    }

    /**
     * Focus the first day of the next month.
     */
    private focusFirstDayOfNextMonth(currentMonth: CalendarMonthBlock, event: KeyboardEvent): void {
        const nextMonthDate = this.dateAdapter.addCalendarMonths(currentMonth.date, 1);
        const nextMonthKey = this.getMonthKey(nextMonthDate);

        const viewport = this.virtualViewport();
        if (!viewport) return;

        const container = viewport.getElementRef().nativeElement;
        let nextMonthElement = container.querySelector(`[data-month-key="${nextMonthKey}"]`);

        if (!nextMonthElement) {
            this.scrollToDate(nextMonthDate, 'auto');
            requestAnimationFrame(() => {
                nextMonthElement = container.querySelector(`[data-month-key="${nextMonthKey}"]`);
                if (nextMonthElement) {
                    const targetButton = nextMonthElement.querySelector(
                        `button[data-day="1"]`,
                    ) as HTMLElement | null;
                    if (targetButton) {
                        event.preventDefault();
                        targetButton.focus();
                    }
                }
            });
            return;
        }

        const targetButton = nextMonthElement.querySelector(
            `button[data-day="1"]`,
        ) as HTMLElement | null;
        if (targetButton) {
            event.preventDefault();
            targetButton.focus();
        }
    }
}
