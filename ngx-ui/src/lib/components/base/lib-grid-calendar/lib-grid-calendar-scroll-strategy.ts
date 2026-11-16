/**
 * @license
 * Custom Virtual Scroll Strategy for Calendar Month Blocks
 *
 * This strategy handles months with variable heights (4-6 weeks per month).
 * It uses height estimation based on week count and caches actual heights
 * once measured for improved accuracy.
 */

import { coerceNumberProperty, type NumberInput } from '@angular/cdk/coercion';
import type { ListRange } from '@angular/cdk/collections';
import {
    type CdkVirtualScrollViewport,
    VIRTUAL_SCROLL_STRATEGY,
    type VirtualScrollStrategy,
} from '@angular/cdk/scrolling';
import {
    DOCUMENT,
    Directive,
    forwardRef,
    inject,
    Input,
    type OnChanges,
    type SimpleChanges,
} from '@angular/core';
import { type Observable, Subject, distinctUntilChanged } from 'rxjs';
import { LibUiScaleService } from '../../../services/ui-scale/lib-ui-scale.service';
import { measureRootFontPx, scaleDesignPx } from '../lib-grid-table/lib-grid-table-scroll-strategy';
import type { CalendarMonthBlock } from './lib-grid-calendar.types';

// ============================================
// Configuration Constants
// ============================================

// The three defaults below are design px at a 16px root: the strategy lays
// them out at the root font size the directive is given, so a 1.25 scale (a
// 20px root) estimates the rem-sized blocks the stylesheet draws instead of
// the 16px ones. The header and row go through `scaleDesignPx`, so below 16px
// their px figure holds, as it always has; the month gap is a bare rem in the
// stylesheet, so it is laid out as one (`designRemPx`).

/**
 * Default height for month header (year label + month name + margins).
 * Measured from actual DOM: ~56px at a 16px root
 * Note: margin-bottom is not included in getBoundingClientRect measurements
 */
const DEFAULT_MONTH_HEADER_HEIGHT = 56;

/**
 * Default height for each week row.
 * This varies with viewport width due to aspect-ratio: 1 on cells.
 * Using a conservative estimate (~165px for 1920px width at a 16px root).
 * Actual heights are measured and cached for accuracy.
 */
const DEFAULT_WEEK_ROW_HEIGHT = 165;

/**
 * Default padding/margin for each month block.
 * This accounts for margin-bottom between months (--calendar-month-gap: 2rem = 32px at a 16px root).
 * Note: getBoundingClientRect doesn't include margins, so we must add this explicitly.
 */
const DEFAULT_MONTH_PADDING = 32;

/**
 * A design figure (px at a 16px root) the stylesheet writes as a bare rem,
 * in px at `rootFontPx`. Unlike `scaleDesignPx` it has no px floor, because
 * `--calendar-month-gap: 2rem` has none: material's root is 14px at scale 1
 * and retro's 9.6px, so the gap is 28px and 19.2px there, not 32. Adding 32
 * to every measured block put each one 4px (material) or 8px (retro at a
 * 1.25 scale) below where the browser draws it: the scroll jumped at every
 * month boundary.
 */
function designRemPx(designPx: number, rootFontPx: number): number {
    const px = (designPx / 16) * rootFontPx;
    return Number.isFinite(px) && px > 0 ? px : designPx;
}

/** Number of pixels of buffer to render beyond the viewport */
const BUFFER_PX = 400;

/** Number of months to buffer before and after visible range */
const MONTH_BUFFER = 2;

// ============================================
// Height Estimator
// ============================================

/**
 * Configuration for month height calculation.
 * Can be adjusted based on CSS styling and responsive breakpoints.
 */
export interface CalendarHeightConfig {
    /** Height of the month header section in pixels */
    monthHeaderHeight: number;
    /** Height of each week row in pixels */
    weekRowHeight: number;
    /**
     * Additional padding/margin per month block. Fit mode sets it to 0 and
     * pins each block's CSS height to header + weeks × row, so the estimate
     * IS the rendered height and scrollToIndex lands on a month edge exactly.
     */
    monthPadding: number;
}

const DEFAULT_HEIGHT_CONFIG: CalendarHeightConfig = {
    monthHeaderHeight: DEFAULT_MONTH_HEADER_HEIGHT,
    weekRowHeight: DEFAULT_WEEK_ROW_HEIGHT,
    monthPadding: DEFAULT_MONTH_PADDING,
};

/**
 * Design header and row heights (px at a 16px root) and the default month
 * gap, laid out at `rootFontPx` ({@link scaleDesignPx}): what the strategy
 * estimates with before anything has been measured, and the header and gap
 * it keeps estimating unrendered months with in scrolling mode.
 */
function designHeightConfig(
    monthHeaderHeight: number,
    weekRowHeight: number,
    rootFontPx: number,
): CalendarHeightConfig {
    return {
        monthHeaderHeight: scaleDesignPx(monthHeaderHeight, rootFontPx),
        weekRowHeight: scaleDesignPx(weekRowHeight, rootFontPx),
        monthPadding: designRemPx(DEFAULT_MONTH_PADDING, rootFontPx),
    };
}

/**
 * Cached height information for a month.
 */
interface MonthHeightCache {
    /** The calculated or measured height */
    value: number;
    /** Whether this is a predicted height or actual measured height */
    source: 'predicted' | 'actual';
    /** Number of weeks in this month (for validation) */
    weekCount: number;
}

/**
 * Estimates the height of a calendar month block based on its week count.
 * This provides a reasonable approximation for layout calculations.
 *
 * @param month The month block to estimate height for
 * @param config Height configuration
 * @returns Estimated height in pixels
 */
export function estimateMonthHeight(
    month: CalendarMonthBlock,
    config: CalendarHeightConfig = DEFAULT_HEIGHT_CONFIG,
): number {
    const weekCount = month.weeks.length;
    return config.monthHeaderHeight + weekCount * config.weekRowHeight + config.monthPadding;
}

// ============================================
// Custom Virtual Scroll Strategy
// ============================================

/**
 * Virtual scrolling strategy for calendar month blocks with variable heights.
 *
 * This strategy:
 * - Estimates heights based on week count per month
 * - Caches actual heights once measured from DOM
 * - Supports scrolling to specific months/dates
 * - Handles buffer zones for smooth scrolling
 *
 * @example
 * ```html
 * <cdk-virtual-scroll-viewport
 *   libCalendarVirtualScroll
 *   [months]="monthBlocks()">
 *   <div *cdkVirtualFor="let month of monthBlocks()">
 *     ...
 *   </div>
 * </cdk-virtual-scroll-viewport>
 * ```
 */
export class CalendarMonthVirtualScrollStrategy implements VirtualScrollStrategy {
    // ==================== Observable ====================

    private _scrolledIndexChange$ = new Subject<number>();

    /** Emits when the index of the first visible month changes */
    scrolledIndexChange: Observable<number> = this._scrolledIndexChange$.pipe(
        distinctUntilChanged(),
    );

    // ==================== State ====================

    /** Reference to the attached viewport */
    private _viewport: CdkVirtualScrollViewport | null = null;

    /** The list of month blocks being scrolled */
    private _months: CalendarMonthBlock[] = [];

    /** Cache of month heights (predicted and actual) */
    private _heightCache = new Map<string, MonthHeightCache>();

    /** Height configuration */
    private _config: CalendarHeightConfig;

    /** Buffer size in pixels */
    private _bufferPx: number;

    /** Reference to the scroll wrapper element for DOM measurements */
    private _wrapper: ChildNode | null = null;

    /** Enable debug logging */
    private _debug = false;

    /** Last emitted scroll index (for hysteresis) */
    private _lastEmittedIndex = -1;

    /** Last content offset we set (to avoid small adjustments) */
    private _lastContentOffset = -1;

    /** Last scroll offset processed (to ignore tiny oscillations) */
    private _lastScrollOffset = -1;

    // ==================== Constructor ====================

    constructor(
        bufferPx: number = BUFFER_PX,
        config: CalendarHeightConfig = DEFAULT_HEIGHT_CONFIG,
    ) {
        this._bufferPx = bufferPx;
        this._config = config;
    }

    // ==================== VirtualScrollStrategy Interface ====================

    /**
     * Attaches this scroll strategy to a viewport.
     */
    attach(viewport: CdkVirtualScrollViewport): void {
        this._viewport = viewport;
        this._wrapper = viewport.getElementRef().nativeElement.childNodes[0];

        this._log('attach', { dataLength: this._months.length });

        if (this._months.length) {
            this._viewport.setTotalContentSize(this._getTotalHeight());
            this._updateRenderedRange();
        }
    }

    /**
     * Detaches this scroll strategy from the currently attached viewport.
     */
    detach(): void {
        this._log('detach');
        this._viewport = null;
        this._wrapper = null;
    }

    /**
     * Called when the viewport is scrolled.
     */
    onContentScrolled(): void {
        if (this._viewport) {
            this._updateRenderedRange();
        }
    }

    /**
     * Called when the length of the data changes.
     */
    onDataLengthChanged(): void {
        this._log('onDataLengthChanged', { length: this._months.length });

        if (!this._viewport) return;

        this._viewport.setTotalContentSize(this._getTotalHeight());
        this._updateRenderedRange();
    }

    /**
     * Called when the range of items rendered in the DOM has changed.
     */
    onContentRendered(): void {
        if (!this._viewport) return;

        // Update height cache with actual measured heights
        this._updateHeightCacheFromDOM();
    }

    /**
     * Called when the offset of the rendered items changed.
     */
    onRenderedOffsetChanged(): void {
        // No-op for this strategy
    }

    /**
     * Scroll to the offset for the given index.
     */
    scrollToIndex(index: number, behavior: ScrollBehavior = 'auto'): void {
        if (!this._viewport) return;

        const offset = this._getOffsetForIndex(index);
        const dataLength = this._viewport.getDataLength();

        // Calculate visible count and buffer for the target index
        const visibleCount = this._getMonthCountInViewport(index);
        const bufferCount =
            Math.ceil(this._bufferPx / this._config.weekRowHeight / 4) + MONTH_BUFFER;

        // Calculate the rendered range centered on the target index
        const range: ListRange = {
            start: Math.max(0, index - bufferCount),
            end: Math.min(dataLength, index + visibleCount + bufferCount),
        };

        const contentOffset = this._getOffsetForIndex(range.start);

        this._log('scrollToIndex', { index, offset, behavior, range, contentOffset });

        // Set the rendered range BEFORE scrolling so content is ready
        this._viewport.setRenderedRange(range);
        this._viewport.setRenderedContentOffset(contentOffset);

        // Reset hysteresis state
        this._lastEmittedIndex = index;
        this._lastContentOffset = contentOffset;
        this._lastScrollOffset = offset;

        // Now scroll to the target offset
        this._viewport.scrollToOffset(offset, behavior);

        // Emit the index change
        this._scrolledIndexChange$.next(index);
    }

    // ==================== Public Methods ====================

    /**
     * Updates the list of months and recalculates the layout.
     */
    updateMonths(months: CalendarMonthBlock[]): void {
        this._log('updateMonths', { count: months.length });
        this._months = months;

        if (this._viewport) {
            this._viewport.setTotalContentSize(this._getTotalHeight());
            this._updateRenderedRange();
        }
    }

    /**
     * Updates the height configuration (e.g., for responsive breakpoints).
     */
    updateConfig(config: Partial<CalendarHeightConfig>): void {
        this._config = { ...this._config, ...config };
        // Clear cache since heights may have changed
        this._heightCache.clear();

        if (this._viewport) {
            this._viewport.setTotalContentSize(this._getTotalHeight());
            this._updateRenderedRange();
        }
    }

    /**
     * Updates the buffer size.
     */
    updateBufferSize(bufferPx: number): void {
        this._bufferPx = bufferPx;
        if (this._viewport) {
            this._updateRenderedRange();
        }
    }

    /**
     * Calculates and updates height config based on container width.
     * Call this after the viewport is attached and sized.
     *
     * @param containerWidth The width of the content area (viewport - scrollbar)
     * @param leftPadding Left padding of content wrapper, in px (1rem in CSS)
     * @param rightPadding Right padding of content wrapper, in px (0.5rem in CSS)
     * @param cellGap Gap between cells (from CSS --calendar-cell-gap)
     */
    calculateHeightFromWidth(
        containerWidth: number,
        leftPadding = 16,
        rightPadding = 8,
        cellGap = 2,
    ): void {
        // Table width = container - padding
        const tableWidth = containerWidth - leftPadding - rightPadding;

        // Cell width = table width / 7 columns
        const cellWidth = tableWidth / 7;

        // Button width = cell width - cell padding (cellGap total, half on each side)
        const buttonWidth = cellWidth - cellGap;

        // Button height = button width (aspect-ratio: 1)
        // Cell height = button height + cell padding = button width + cell gap
        // Add 2px buffer for browser subpixel rounding across 7 columns
        const weekRowHeight = Math.ceil(buttonWidth + cellGap) + 2;

        this._log('calculateHeightFromWidth', {
            containerWidth,
            tableWidth,
            cellWidth,
            buttonWidth,
            weekRowHeight,
        });

        this._config = {
            ...this._config,
            weekRowHeight,
        };

        // Clear cache and recalculate
        this._heightCache.clear();
        if (this._viewport) {
            this._viewport.setTotalContentSize(this._getTotalHeight());
        }
    }

    /**
     * Scrolls to a specific month by its key (YYYY-MM format).
     */
    scrollToMonthKey(monthKey: string, behavior: ScrollBehavior = 'auto'): void {
        const index = this._months.findIndex(m => m.monthKey === monthKey);
        if (index >= 0) {
            this.scrollToIndex(index, behavior);
        }
    }

    /**
     * Gets the currently visible month index.
     */
    getVisibleMonthIndex(): number {
        if (!this._viewport) return 0;

        const scrollOffset = this._viewport.measureScrollOffset();
        return this._getIndexForOffset(scrollOffset);
    }

    /**
     * The scroll offset of a month's top edge, by the heights this strategy
     * is using (measured where it has measured, estimated elsewhere). Fit
     * mode snaps to these edges and names the month under the viewport by
     * them, since its blocks differ in height by their week count.
     */
    getOffsetForIndex(index: number): number {
        return this._getOffsetForIndex(index);
    }

    /** The month whose block contains a scroll offset (see `getOffsetForIndex`). */
    getIndexForOffset(offset: number): number {
        return this._getIndexForOffset(offset);
    }

    /** One month's height as this strategy is using it; 0 for an index out of range. */
    getMonthHeight(index: number): number {
        if (index < 0 || index >= this._months.length) return 0;
        return this._getMonthHeight(this._months[index]);
    }

    /**
     * Enable or disable debug logging.
     */
    setDebug(enabled: boolean): void {
        this._debug = enabled;
    }

    /**
     * Clears the height cache (e.g., after resize).
     * Forces re-measurement of all visible items.
     */
    clearHeightCache(): void {
        this._heightCache.clear();
        this._lastEmittedIndex = -1; // Reset hysteresis
        this._lastContentOffset = -1;
        this._lastScrollOffset = -1;
        this._log('clearHeightCache');

        if (this._viewport) {
            this._viewport.setTotalContentSize(this._getTotalHeight());
        }
    }

    // ==================== Private Methods ====================

    /**
     * Gets the height of a month (cached or estimated).
     */
    private _getMonthHeight(month: CalendarMonthBlock): number {
        const cached = this._heightCache.get(month.monthKey);

        if (cached) {
            return cached.value;
        }

        // Estimate and cache the height
        const height = estimateMonthHeight(month, this._config);
        this._heightCache.set(month.monthKey, {
            value: height,
            source: 'predicted',
            weekCount: month.weeks.length,
        });

        return height;
    }

    /**
     * Calculates the total height of all months.
     */
    private _getTotalHeight(): number {
        return this._months.reduce((total, month) => total + this._getMonthHeight(month), 0);
    }

    /**
     * Gets the scroll offset for a given month index.
     */
    private _getOffsetForIndex(index: number): number {
        let offset = 0;
        for (let i = 0; i < index && i < this._months.length; i++) {
            offset += this._getMonthHeight(this._months[i]);
        }
        return offset;
    }

    /**
     * Gets the month index for a given scroll offset.
     */
    private _getIndexForOffset(offset: number): number {
        let accumulatedOffset = 0;

        for (let i = 0; i < this._months.length; i++) {
            const height = this._getMonthHeight(this._months[i]);
            accumulatedOffset += height;

            // Strictly greater: an offset exactly at a block's top edge belongs
            // to THAT block, not the one that ends there. With estimated
            // heights the difference was academic; in fit mode every scroll
            // position is a block edge, and `>=` put the month label one
            // month behind the month on screen.
            if (accumulatedOffset > offset) {
                return i;
            }
        }

        return Math.max(0, this._months.length - 1);
    }

    /**
     * Determines how many months fit in the viewport starting from a given index.
     */
    private _getMonthCountInViewport(startIndex: number): number {
        if (!this._viewport) return 1;

        const viewportSize = this._viewport.getViewportSize();
        let totalHeight = 0;

        for (let i = startIndex; i < this._months.length; i++) {
            totalHeight += this._getMonthHeight(this._months[i]);
            if (totalHeight >= viewportSize) {
                return i - startIndex + 1;
            }
        }

        return Math.max(1, this._months.length - startIndex);
    }

    /**
     * Updates the rendered range based on current scroll position.
     */
    private _updateRenderedRange(): void {
        if (!this._viewport) return;

        const scrollOffset = this._viewport.measureScrollOffset();

        // Ignore tiny scroll oscillations (less than 10px from last processed offset)
        // This prevents feedback loops where setRenderedContentOffset causes small scroll adjustments
        if (this._lastScrollOffset >= 0 && Math.abs(scrollOffset - this._lastScrollOffset) < 10) {
            return;
        }
        this._lastScrollOffset = scrollOffset;

        const dataLength = this._viewport.getDataLength();
        const currentRange = this._viewport.getRenderedRange();

        // Find the first visible month
        const scrollIndex = this._getIndexForOffset(scrollOffset);

        // Calculate how many months fit in the viewport
        const visibleCount = this._getMonthCountInViewport(scrollIndex);

        // Calculate buffer in terms of months (not pixels)
        const bufferCount =
            Math.ceil(this._bufferPx / this._config.weekRowHeight / 4) + MONTH_BUFFER;

        // Calculate the new range
        const range: ListRange = {
            start: Math.max(0, scrollIndex - bufferCount),
            end: Math.min(dataLength, scrollIndex + visibleCount + bufferCount),
        };

        // Only update if range changed significantly
        const rangeStartChanged = range.start !== currentRange.start;
        const rangeEndChanged = range.end !== currentRange.end;

        if (rangeStartChanged || rangeEndChanged) {
            // Calculate new content offset
            const newContentOffset = this._getOffsetForIndex(range.start);

            // Only apply changes if:
            // 1. Range start changed (need to reposition content), AND
            // 2. The offset change is significant (> 20px) to avoid jitter
            const offsetDiff = Math.abs(newContentOffset - this._lastContentOffset);
            const shouldUpdateOffset = this._lastContentOffset < 0 || offsetDiff > 20;

            if (rangeStartChanged && shouldUpdateOffset) {
                this._log('updateRenderedRange', {
                    scrollOffset,
                    scrollIndex,
                    visibleCount,
                    range,
                });

                this._viewport.setRenderedRange(range);
                this._viewport.setRenderedContentOffset(newContentOffset);
                this._lastContentOffset = newContentOffset;
            } else if (rangeEndChanged && !rangeStartChanged) {
                // Only end changed, just update range without repositioning
                this._viewport.setRenderedRange(range);
            }
        }

        // Emit scrolled index with hysteresis to prevent flickering at boundaries
        const indexToEmit = this._getScrollIndexWithHysteresis(scrollOffset, scrollIndex);
        this._scrolledIndexChange$.next(indexToEmit);
    }

    /**
     * Adds hysteresis to scroll index to prevent flickering at month boundaries.
     * Only changes the emitted index if we've scrolled significantly into the new month.
     */
    private _getScrollIndexWithHysteresis(scrollOffset: number, calculatedIndex: number): number {
        // On first call, just return the calculated index
        if (this._lastEmittedIndex < 0) {
            this._lastEmittedIndex = calculatedIndex;
            return calculatedIndex;
        }

        // If same index, nothing to do
        if (calculatedIndex === this._lastEmittedIndex) {
            return calculatedIndex;
        }

        // Calculate the offset where the calculated index starts
        const indexStartOffset = this._getOffsetForIndex(calculatedIndex);
        const indexHeight = this._getMonthHeight(this._months[calculatedIndex]);

        // Require scrolling at least 15% into the new month before switching
        const hysteresisThreshold = indexHeight * 0.15;

        // If scrolling forward (to higher index)
        if (calculatedIndex > this._lastEmittedIndex) {
            // Only switch if we're past the threshold into the new month
            if (scrollOffset >= indexStartOffset + hysteresisThreshold) {
                this._lastEmittedIndex = calculatedIndex;
            }
        }
        // If scrolling backward (to lower index)
        else {
            const prevIndexStart = this._getOffsetForIndex(this._lastEmittedIndex);
            // Only switch if we've scrolled back past the threshold
            if (scrollOffset < prevIndexStart - hysteresisThreshold) {
                this._lastEmittedIndex = calculatedIndex;
            }
        }

        return this._lastEmittedIndex;
    }

    /**
     * Updates the height cache by measuring actual DOM heights.
     * Note: We don't update total content size here to avoid scroll jitter.
     * Total content size is only updated on init, data change, or resize.
     */
    private _updateHeightCacheFromDOM(): void {
        if (!this._wrapper || !this._viewport) return;

        const nodes = Array.from(this._wrapper.childNodes);

        for (const node of nodes) {
            const element = node as HTMLElement;

            // Check if this is a month block element
            if (element.nodeType === Node.ELEMENT_NODE) {
                const monthKey = element.getAttribute('data-month-key');

                if (monthKey) {
                    const cached = this._heightCache.get(monthKey);

                    // Update if we don't have an actual measurement yet
                    if (!cached || cached.source !== 'actual') {
                        const rectHeight = element.getBoundingClientRect().height;

                        if (rectHeight > 0) {
                            // Add margin-bottom (which isn't included in getBoundingClientRect)
                            // This corresponds to --calendar-month-gap in CSS
                            const height = rectHeight + this._config.monthPadding;

                            const month = this._months.find(m => m.monthKey === monthKey);
                            this._heightCache.set(monthKey, {
                                value: height,
                                source: 'actual',
                                weekCount: month?.weeks.length ?? 0,
                            });

                            this._log('measureHeight', {
                                monthKey,
                                rectHeight,
                                height,
                                source: 'actual',
                            });
                        }
                    }
                }
            }
        }

        // Note: We intentionally don't update total content size here.
        // Doing so during scrolling causes jitter. Size is updated on init/resize only.
    }

    /**
     * Debug logging helper.
     */
    private _log(method: string, data?: unknown): void {
        if (this._debug) {
            console.info(`[CalendarVirtualScroll] ${method}`, data);
        }
    }
}

// ============================================
// Directive
// ============================================

/**
 * Directive that provides the CalendarMonthVirtualScrollStrategy to a viewport.
 *
 * `monthHeaderHeight` and `weekRowHeight` are design px at a 16px root, laid
 * out at the root font size: what `1rem` resolves to on the document when the
 * directive is created, then whatever the host passes to
 * {@link setRootFontPx} (the calendar does on every resize and every
 * {@link LibUiScaleService.rootFontPx} change).
 *
 * @example
 * ```html
 * <cdk-virtual-scroll-viewport
 *   libCalendarVirtualScroll
 *   [months]="monthBlocks()"
 *   [debug]="true">
 *   ...
 * </cdk-virtual-scroll-viewport>
 * ```
 */
@Directive({
    selector: 'cdk-virtual-scroll-viewport[libCalendarVirtualScroll]',
    standalone: true,
    providers: [
        {
            provide: VIRTUAL_SCROLL_STRATEGY,
            useFactory: (dir: LibCalendarVirtualScrollDirective) => dir._scrollStrategy,
            deps: [forwardRef(() => LibCalendarVirtualScrollDirective)],
        },
    ],
    exportAs: 'libCalendarVirtualScroll',
})
export class LibCalendarVirtualScrollDirective implements OnChanges {
    private readonly document = inject(DOCUMENT);
    private readonly uiScale = inject(LibUiScaleService);

    /** The root font size, in px, the design heights are laid out at. */
    private _rootFontPx = this.resolveRootFontPx();

    /** The scroll strategy instance */
    _scrollStrategy = new CalendarMonthVirtualScrollStrategy(
        BUFFER_PX,
        designHeightConfig(DEFAULT_MONTH_HEADER_HEIGHT, DEFAULT_WEEK_ROW_HEIGHT, this._rootFontPx),
    );

    /** The list of calendar months */
    @Input()
    set months(value: CalendarMonthBlock[] | null) {
        if (value) {
            this._scrollStrategy.updateMonths(value);
        }
    }

    /** Buffer size in pixels beyond the viewport */
    @Input()
    get bufferPx(): number {
        return this._bufferPx;
    }
    set bufferPx(value: NumberInput) {
        this._bufferPx = coerceNumberProperty(value);
    }
    private _bufferPx = BUFFER_PX;

    /** Height of the month header: design px at a 16px root */
    @Input()
    get monthHeaderHeight(): number {
        return this._monthHeaderHeight;
    }
    set monthHeaderHeight(value: NumberInput) {
        this._monthHeaderHeight = coerceNumberProperty(value);
    }
    private _monthHeaderHeight = DEFAULT_MONTH_HEADER_HEIGHT;

    /** Height of each week row: design px at a 16px root */
    @Input()
    get weekRowHeight(): number {
        return this._weekRowHeight;
    }
    set weekRowHeight(value: NumberInput) {
        this._weekRowHeight = coerceNumberProperty(value);
    }
    private _weekRowHeight = DEFAULT_WEEK_ROW_HEIGHT;

    /** Enable debug logging */
    @Input()
    set debug(value: boolean) {
        this._scrollStrategy.setDebug(value);
    }

    ngOnChanges(changes: SimpleChanges): void {
        // Only the inputs that changed. A `months` change (infinite scroll,
        // a date-range rebuild) used to re-apply the height inputs too, which
        // overwrote whatever `calculateHeightFromWidth` or fit mode's
        // `updateConfig` had measured and cleared the height cache with it.
        if ('monthHeaderHeight' in changes || 'weekRowHeight' in changes) {
            this.applyDesignHeights();
        }
        if ('bufferPx' in changes) {
            this._scrollStrategy.updateBufferSize(this._bufferPx);
        }
    }

    /**
     * What `1rem` resolves to, in px: measured from the document, which
     * includes a look's rebasing of `<html>` (material's 0.875rem) that the
     * service's figure leaves out; the service's figure where there is
     * nothing to measure (SSR, jsdom).
     */
    resolveRootFontPx(): number {
        return measureRootFontPx(this.document) ?? this.uiScale.rootFontPx();
    }

    /** The root font size, in px, the design heights are currently laid out at. */
    get rootFontPx(): number {
        return this._rootFontPx;
    }

    /**
     * Lays the design heights out at a new root font size. Returns whether
     * it changed; when it did, the strategy is back on the scaled design
     * estimates, and a measured row height (`calculateHeightFromWidth`, fit
     * mode's `updateConfig`) has to be applied again after it.
     */
    setRootFontPx(rootFontPx: number): boolean {
        if (rootFontPx === this._rootFontPx) return false;
        this._rootFontPx = rootFontPx;
        this.applyDesignHeights();
        return true;
    }

    private applyDesignHeights(): void {
        this._scrollStrategy.updateConfig(
            designHeightConfig(this._monthHeaderHeight, this._weekRowHeight, this._rootFontPx),
        );
    }

    /**
     * Scrolls to a specific month by key (YYYY-MM format).
     */
    scrollToMonthKey(monthKey: string, behavior: ScrollBehavior = 'auto'): void {
        this._scrollStrategy.scrollToMonthKey(monthKey, behavior);
    }

    /** Fit mode passes its measured header and cell sizes through here. */
    updateConfig(config: Partial<CalendarHeightConfig>): void {
        this._scrollStrategy.updateConfig(config);
    }

    /**
     * Scrolls to a specific month by index.
     */
    scrollToIndex(index: number, behavior: ScrollBehavior = 'auto'): void {
        this._scrollStrategy.scrollToIndex(index, behavior);
    }

    /**
     * Gets the currently visible month index.
     */
    getVisibleMonthIndex(): number {
        return this._scrollStrategy.getVisibleMonthIndex();
    }

    /** The scroll offset of a month's top edge (see the strategy's `getOffsetForIndex`). */
    getOffsetForIndex(index: number): number {
        return this._scrollStrategy.getOffsetForIndex(index);
    }

    /** The month whose block contains a scroll offset. */
    getIndexForOffset(offset: number): number {
        return this._scrollStrategy.getIndexForOffset(offset);
    }

    /** One month's height as the strategy is using it. */
    getMonthHeight(index: number): number {
        return this._scrollStrategy.getMonthHeight(index);
    }

    /**
     * Clears the height cache (call after resize).
     */
    clearHeightCache(): void {
        this._scrollStrategy.clearHeightCache();
    }

    /**
     * Calculates height config from container width.
     */
    calculateHeightFromWidth(
        containerWidth: number,
        leftPadding?: number,
        rightPadding?: number,
        cellGap?: number,
    ): void {
        this._scrollStrategy.calculateHeightFromWidth(
            containerWidth,
            leftPadding,
            rightPadding,
            cellGap,
        );
    }
}
