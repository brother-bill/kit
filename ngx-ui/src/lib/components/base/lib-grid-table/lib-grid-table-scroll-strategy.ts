/**
 * @license
 * Custom Virtual Scroll Strategy for Grid Table Rows
 *
 * This strategy handles table rows with variable heights (single-line, multi-line,
 * or expandable content). It uses height estimation based on row data and caches
 * actual heights once measured for improved accuracy.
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
    afterRenderEffect,
    forwardRef,
    inject,
    Input,
    type OnChanges,
} from '@angular/core';
import { type Observable, Subject, distinctUntilChanged } from 'rxjs';
import { LibUiScaleService } from '../../../services/ui-scale/lib-ui-scale.service';
import {
    applyScrollIndexHysteresis,
    createHysteresisState,
    type HeightCacheEntry,
    type HysteresisState,
    resetHysteresisState,
    VirtualScrollHeightCache,
} from '../../../services/virtual-scroll/virtual-scroll.utils';

// ============================================
// Configuration Constants
// ============================================

/**
 * The root font size the row-height numbers are designed at. A row height
 * is a px figure at this root; {@link scaleDesignPx} turns it into the px
 * the stylesheet actually renders at the live root.
 */
export const GRID_TABLE_DESIGN_ROOT_FONT_PX = 16;

/**
 * Default height for a single-line table row: design px at a 16px root
 * (`max(52px, 3.25rem)` in the stylesheet). Measured from a typical row with
 * its padding.
 */
const DEFAULT_ROW_HEIGHT = 52;

/**
 * Default height for rows with two lines of content, design px at a 16px
 * root like {@link DEFAULT_ROW_HEIGHT}.
 */
const DEFAULT_TWO_LINE_ROW_HEIGHT = 72;

/**
 * The px a design figure renders at, given what `1rem` resolves to.
 *
 * The stylesheet sizes every row box as `max(<px>, <px/16 rem>)`, the
 * library's hit-target idiom (responsive.md, High-DPI scaling): the rem term
 * grows it with `--lib-ui-scale` and the user's default font, and the px
 * floor holds today's size where a bare rem would shrink it. It would:
 * material rebases `<html>` on body-medium (0.875rem, 14px at scale 1) and
 * retro on its pixel font's `--font-size-base`, so `3.25rem` alone is 45.5px
 * and 31px there, not 52px. The estimate mirrors the formula exactly, so the
 * scroll arithmetic and the DOM agree at every scale in every look: 52 at a
 * 16px root, 65 at 20px, still 52 at material's 14px.
 */
export function scaleDesignPx(designPx: number, rootFontPx: number): number {
    const ratio = rootFontPx / GRID_TABLE_DESIGN_ROOT_FONT_PX;
    return Number.isFinite(ratio) && ratio > 1 ? designPx * ratio : designPx;
}

/**
 * What `1rem` resolves to on this document in px: the root's computed font
 * size, which already includes `--lib-ui-scale`, the user's default font and
 * the look's own rebasing. `null` without a window to compute styles in
 * (SSR), or where the environment does not resolve it (jsdom), so the caller
 * can fall back to {@link LibUiScaleService.rootFontPx}.
 */
export function measureRootFontPx(document: Document): number | null {
    const view = document.defaultView;
    if (!view || typeof view.getComputedStyle !== 'function') return null;
    const px = Number.parseFloat(view.getComputedStyle(document.documentElement).fontSize);
    return Number.isFinite(px) && px > 0 ? px : null;
}

/**
 * Number of pixels of buffer to render beyond the viewport.
 * Increased to 1000px to ensure smooth scrolling experience even at high speeds.
 */
const DEFAULT_BUFFER_PX = 1000;

/**
 * Number of rows to buffer before and after visible range.
 * Increased to 15 rows minimum for better UX at high scroll speeds.
 */
const ROW_BUFFER = 15;

/**
 * Minimum scroll offset change to trigger a range update.
 * Set to 1 to ensure responsive updates during scrolling.
 */
const _SCROLL_THRESHOLD_PX = 1;

// ============================================
// Row Height Configuration
// ============================================

/**
 * Configuration for row height estimation.
 *
 * The two row heights are design px at a 16px root
 * ({@link GRID_TABLE_DESIGN_ROOT_FONT_PX}); `rootFontPx` is what `1rem`
 * resolves to on the page, and the strategy renders each height through
 * {@link scaleDesignPx} before it is used. `rowPadding` is added after
 * scaling, in px, as is.
 */
export interface GridTableHeightConfig {
    /** Default height for single-line rows, design px at a 16px root */
    defaultRowHeight: number;
    /** Height for two-line rows, design px at a 16px root */
    twoLineRowHeight: number;
    /** Additional padding per row (for margins, borders), px, unscaled */
    rowPadding: number;
    /**
     * What `1rem` resolves to, in px. 16 is the design root: the heights
     * are used as written. 20 (a 1.25 scale) renders 52 as 65; below 16 the
     * stylesheet's px floor holds and so does the estimate.
     */
    rootFontPx: number;
}

const DEFAULT_HEIGHT_CONFIG: GridTableHeightConfig = {
    defaultRowHeight: DEFAULT_ROW_HEIGHT,
    twoLineRowHeight: DEFAULT_TWO_LINE_ROW_HEIGHT,
    rowPadding: 0,
    rootFontPx: GRID_TABLE_DESIGN_ROOT_FONT_PX,
};

/**
 * Row height estimation mode.
 */
export type RowHeightMode = 'fixed' | 'variable' | 'auto';

/**
 * Function to estimate row height based on row data.
 * Return null to use the default height.
 *
 * A returned number is the row's px height as the estimator expects it to
 * render, used as is: unlike the default row height it is NOT a design
 * figure at a 16px root and is not scaled with the root font. The
 * estimator sees the row, so it is the one that knows what the row's
 * content (a wrapped description, an expanded panel) will measure; and the
 * guess is replaced by the measured height as soon as the row renders. An
 * estimator that wants rem-tracking heights multiplies them in itself, or
 * returns `null` for single-line rows so the scaled default applies.
 */
export type RowHeightEstimator<T = unknown> = (row: T, index: number) => number | null;

// ============================================
// Custom Virtual Scroll Strategy
// ============================================

/**
 * Virtual scrolling strategy for grid table rows with variable heights.
 *
 * This strategy:
 * - Supports fixed, variable, or auto-detected row heights
 * - Estimates heights based on row data or uses provided function
 * - Caches actual heights once measured from DOM
 * - Supports scrolling to specific rows
 * - Handles buffer zones for smooth scrolling
 * - Prevents flickering with scroll hysteresis
 *
 * @example
 * ```html
 * <cdk-virtual-scroll-viewport
 *   libGridTableVirtualScroll
 *   [rows]="dataSource()"
 *   [rowKey]="rowKey()"
 *   [defaultRowHeight]="52">
 *   <div *cdkVirtualFor="let row of dataSource()">
 *     ...
 *   </div>
 * </cdk-virtual-scroll-viewport>
 * ```
 */
export class GridTableVirtualScrollStrategy<T = unknown> implements VirtualScrollStrategy {
    // ==================== Observable ====================

    private _scrolledIndexChange$ = new Subject<number>();

    /** Emits when the index of the first visible row changes */
    scrolledIndexChange: Observable<number> = this._scrolledIndexChange$.pipe(
        distinctUntilChanged(),
    );

    // ==================== State ====================

    /** Reference to the attached viewport */
    private _viewport: CdkVirtualScrollViewport | null = null;

    /** The list of rows being scrolled */
    private _rows: T[] = [];

    /** Function to get unique key for a row */
    private _rowKey: ((row: T) => string | number) | null = null;

    /** Height cache using shared utility */
    private _heightCache = new VirtualScrollHeightCache();

    /** Height configuration */
    private _config: GridTableHeightConfig;

    /** Buffer size in pixels */
    private _bufferPx: number;

    /** Row height estimation function */
    private _rowHeightEstimator: RowHeightEstimator<T> | null = null;

    /** Reference to the scroll wrapper element for DOM measurements */
    private _wrapper: HTMLElement | null = null;

    /** Hysteresis state for scroll index */
    private _hysteresisState: HysteresisState;

    /** Enable debug logging */
    private _debug = false;

    // ==================== Constructor ====================

    constructor(
        bufferPx: number = DEFAULT_BUFFER_PX,
        config: GridTableHeightConfig = DEFAULT_HEIGHT_CONFIG,
    ) {
        this._bufferPx = bufferPx;
        this._config = config;
        this._hysteresisState = createHysteresisState();
    }

    // ==================== VirtualScrollStrategy Interface ====================

    /**
     * Attaches this scroll strategy to a viewport.
     */
    attach(viewport: CdkVirtualScrollViewport): void {
        this._viewport = viewport;
        // The wrapper is the cdk-virtual-scroll-content-wrapper element
        this._wrapper = viewport
            .getElementRef()
            .nativeElement.querySelector(
                '.cdk-virtual-scroll-content-wrapper',
            ) as HTMLElement | null;

        this._log('attach', {
            dataLength: this._rows.length,
            viewportSize: viewport.getViewportSize(),
            hasWrapper: !!this._wrapper,
        });

        if (this._rows.length) {
            const totalHeight = this._getTotalHeight();
            this._log('initialLayout', {
                totalHeight,
                rowHeight: this.getDefaultRowHeight(),
                rootFontPx: this._config.rootFontPx,
                bufferPx: this._bufferPx,
            });
            this._viewport.setTotalContentSize(totalHeight);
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
        this._log('onDataLengthChanged', { length: this._rows.length });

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
        const visibleCount = this._getRowCountInViewport(index);
        const bufferCount = Math.ceil(this._bufferPx / this.getDefaultRowHeight()) + ROW_BUFFER;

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
        this._hysteresisState.lastEmittedIndex = index;
        this._hysteresisState.lastContentOffset = contentOffset;
        this._hysteresisState.lastScrollOffset = offset;

        // Now scroll to the target offset
        this._viewport.scrollToOffset(offset, behavior);

        // Emit the index change
        this._scrolledIndexChange$.next(index);
    }

    // ==================== Public Methods ====================

    /**
     * Updates the list of rows and recalculates the layout.
     */
    updateRows(rows: T[]): void {
        this._log('updateRows', { count: rows.length });
        this._rows = rows;

        if (this._viewport) {
            this._viewport.setTotalContentSize(this._getTotalHeight());
            this._updateRenderedRange();
        }
    }

    /**
     * Sets the row key function for identifying rows.
     */
    setRowKey(keyFn: (row: T) => string | number): void {
        this._rowKey = keyFn;
    }

    /**
     * Sets the row height estimator function.
     */
    setRowHeightEstimator(estimator: RowHeightEstimator<T> | null): void {
        this._rowHeightEstimator = estimator;
        // Clear cache since heights may have changed
        this._heightCache.clear();

        if (this._viewport) {
            this._viewport.setTotalContentSize(this._getTotalHeight());
            this._updateRenderedRange();
        }
    }

    /**
     * Updates the height configuration.
     */
    updateConfig(config: Partial<GridTableHeightConfig>): void {
        this._config = { ...this._config, ...config };
        // Clear cache since heights may have changed
        this._heightCache.clear();

        if (this._viewport) {
            this._viewport.setTotalContentSize(this._getTotalHeight());
            this._updateRenderedRange();
        }
    }

    /**
     * The height configuration in force: the design figures, and the root
     * font size they are rendered through.
     */
    getConfig(): Readonly<GridTableHeightConfig> {
        return this._config;
    }

    /**
     * The default single-line row height as it renders, in px: the design
     * figure scaled to the configured root font size
     * ({@link scaleDesignPx}). This is the height every row without a cached
     * or estimated height is laid out at, and the unit the buffer is counted
     * in.
     */
    getDefaultRowHeight(): number {
        return scaleDesignPx(this._config.defaultRowHeight, this._config.rootFontPx);
    }

    /** The two-line row height as it renders, in px (see {@link getDefaultRowHeight}). */
    getTwoLineRowHeight(): number {
        return scaleDesignPx(this._config.twoLineRowHeight, this._config.rootFontPx);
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
     * Gets the currently visible row index.
     */
    getVisibleRowIndex(): number {
        if (!this._viewport) return 0;

        const scrollOffset = this._viewport.measureScrollOffset();
        return this._getIndexForOffset(scrollOffset);
    }

    /**
     * Enable or disable debug logging.
     */
    setDebug(enabled: boolean): void {
        this._debug = enabled;
    }

    /**
     * Clears the height cache (e.g., after resize or content change).
     * Forces re-measurement of all visible items.
     */
    clearHeightCache(): void {
        this._heightCache.clear();
        resetHysteresisState(this._hysteresisState);
        this._log('clearHeightCache');

        if (this._viewport) {
            this._viewport.setTotalContentSize(this._getTotalHeight());
        }
    }

    /**
     * Invalidates the height cache for specific row keys.
     * Useful when row content has changed (e.g., expanded/collapsed).
     */
    invalidateRowHeights(keys: (string | number)[]): void {
        for (const key of keys) {
            // Remove from cache to force re-estimation
            (
                this._heightCache as unknown as { cache: Map<string | number, HeightCacheEntry> }
            ).cache.delete(key);
        }

        if (this._viewport) {
            this._viewport.setTotalContentSize(this._getTotalHeight());
        }
    }

    /**
     * Manually set the height for a specific row.
     * Useful for expandable rows where height is known after expansion.
     */
    setRowHeight(key: string | number, height: number): void {
        this._heightCache.set(key, {
            value: height,
            source: 'actual',
        });

        if (this._viewport) {
            this._viewport.setTotalContentSize(this._getTotalHeight());
        }
    }

    // ==================== Private Methods ====================

    /**
     * Gets the key for a row.
     */
    private _getRowKey(row: T, index: number): string | number {
        if (this._rowKey) {
            return this._rowKey(row);
        }
        return index;
    }

    /**
     * Gets the height of a row (cached or estimated).
     */
    private _getRowHeight(row: T, index: number): number {
        const key = this._getRowKey(row, index);
        const cached = this._heightCache.get(key);

        if (cached) {
            return cached.value;
        }

        // Estimate and cache the height. An estimator's figure is the px it
        // expects the row to render at and is used as is; only the default
        // is a design figure that scales with the root font.
        let height: number;

        if (this._rowHeightEstimator) {
            const estimated = this._rowHeightEstimator(row, index);
            height = estimated ?? this.getDefaultRowHeight();
        } else {
            height = this.getDefaultRowHeight();
        }

        height += this._config.rowPadding;

        this._heightCache.set(key, {
            value: height,
            source: 'predicted',
        });

        return height;
    }

    /**
     * Gets the height at a specific index without row reference.
     * Used for hysteresis calculations.
     */
    private _getHeightAtIndex(index: number): number {
        if (index < 0 || index >= this._rows.length) {
            return this.getDefaultRowHeight();
        }
        return this._getRowHeight(this._rows[index], index);
    }

    /**
     * Calculates the total height of all rows.
     */
    private _getTotalHeight(): number {
        let total = 0;
        for (let i = 0; i < this._rows.length; i++) {
            total += this._getRowHeight(this._rows[i], i);
        }
        return total;
    }

    /**
     * Gets the scroll offset for a given row index.
     */
    private _getOffsetForIndex(index: number): number {
        let offset = 0;
        const count = Math.min(index, this._rows.length);
        for (let i = 0; i < count; i++) {
            offset += this._getRowHeight(this._rows[i], i);
        }
        return offset;
    }

    /**
     * Gets the row index for a given scroll offset.
     */
    private _getIndexForOffset(offset: number): number {
        let accumulatedOffset = 0;

        for (let i = 0; i < this._rows.length; i++) {
            const height = this._getRowHeight(this._rows[i], i);
            accumulatedOffset += height;

            if (accumulatedOffset >= offset) {
                return i;
            }
        }

        return Math.max(0, this._rows.length - 1);
    }

    /**
     * Determines how many rows fit in the viewport starting from a given index.
     */
    private _getRowCountInViewport(startIndex: number): number {
        if (!this._viewport) return 1;

        const viewportSize = this._viewport.getViewportSize();
        let totalHeight = 0;

        for (let i = startIndex; i < this._rows.length; i++) {
            totalHeight += this._getRowHeight(this._rows[i], i);
            if (totalHeight >= viewportSize) {
                return i - startIndex + 1;
            }
        }

        return Math.max(1, this._rows.length - startIndex);
    }

    /**
     * Updates the rendered range based on current scroll position.
     */
    private _updateRenderedRange(): void {
        if (!this._viewport) return;

        const startTime = this._debug ? performance.now() : 0;
        const scrollOffset = this._viewport.measureScrollOffset();
        const dataLength = this._viewport.getDataLength();
        const currentRange = this._viewport.getRenderedRange();

        // Find the first visible row
        const scrollIndex = this._getIndexForOffset(scrollOffset);

        // Calculate how many rows fit in the viewport
        const visibleCount = this._getRowCountInViewport(scrollIndex);

        // Calculate buffer in terms of rows - be generous with the buffer
        const bufferCount = Math.ceil(this._bufferPx / this.getDefaultRowHeight()) + ROW_BUFFER;

        // Calculate the new range
        const range: ListRange = {
            start: Math.max(0, scrollIndex - bufferCount),
            end: Math.min(dataLength, scrollIndex + visibleCount + bufferCount),
        };

        // Calculate new content offset
        const newContentOffset = this._getOffsetForIndex(range.start);

        // Always update if range changed - be responsive to scrolling
        const rangeChanged = range.start !== currentRange.start || range.end !== currentRange.end;

        if (rangeChanged) {
            this._log('updateRenderedRange', {
                scrollOffset,
                scrollIndex,
                visibleCount,
                bufferCount,
                range,
                currentRange,
                newContentOffset,
                timeSinceLastUpdate:
                    this._hysteresisState.lastScrollOffset >= 0
                        ? `${scrollOffset - this._hysteresisState.lastScrollOffset}px`
                        : 'first',
            });

            this._viewport.setRenderedRange(range);
            this._viewport.setRenderedContentOffset(newContentOffset);
            this._hysteresisState.lastContentOffset = newContentOffset;
        }

        this._hysteresisState.lastScrollOffset = scrollOffset;

        // Emit scrolled index with hysteresis (only for external consumers)
        const indexToEmit = applyScrollIndexHysteresis(
            scrollOffset,
            scrollIndex,
            this._hysteresisState,
            idx => this._getOffsetForIndex(idx),
            idx => this._getHeightAtIndex(idx),
        );
        this._hysteresisState.lastEmittedIndex = indexToEmit;
        this._scrolledIndexChange$.next(indexToEmit);

        if (this._debug && startTime) {
            const elapsed = performance.now() - startTime;
            if (elapsed > 5) {
                console.warn(
                    `[GridTableVirtualScroll] _updateRenderedRange took ${elapsed.toFixed(2)}ms`,
                );
            }
        }
    }

    /**
     * Updates the height cache by measuring actual DOM heights.
     * For tables, we need to traverse: wrapper -> table -> tbody -> tr
     */
    private _updateHeightCacheFromDOM(): void {
        if (!this._wrapper || !this._viewport) return;

        // For table structure, find the tbody first
        // Structure: wrapper (cdk-virtual-scroll-content-wrapper) -> table -> tbody -> tr
        const table = this._wrapper.querySelector('table');
        const tbody = table?.querySelector('tbody');
        const rows = tbody?.querySelectorAll('tr[data-row-key]');

        if (!rows || rows.length === 0) {
            return;
        }

        let cacheUpdated = false;

        rows.forEach((node: Element) => {
            const key = node.getAttribute('data-row-key');

            if (key !== null && !this._heightCache.hasActual(key)) {
                const rectHeight = (node as HTMLElement).getBoundingClientRect().height;

                if (rectHeight > 0) {
                    this._heightCache.set(key, {
                        value: rectHeight + this._config.rowPadding,
                        source: 'actual',
                    });
                    cacheUpdated = true;
                }
            }
        });

        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- cacheUpdated is set inside forEach
        if (cacheUpdated) {
            this._log('heightCacheUpdated', {
                cacheSize: this._heightCache.size,
                rowsFound: rows.length,
            });
        }

        // Note: We intentionally don't update total content size here during scrolling
        // to avoid jitter. Size is updated on init/resize/data change only.
    }

    /**
     * Debug logging helper.
     */
    private _log(method: string, data?: unknown): void {
        if (this._debug) {
            console.info(`[GridTableVirtualScroll] ${method}`, data);
        }
    }
}

// ============================================
// Directive
// ============================================

/**
 * Directive that provides the GridTableVirtualScrollStrategy to a viewport.
 *
 * The row heights it takes are design px at a 16px root and follow the
 * root font size: the directive reads what `1rem` resolves to from the
 * document and hands it to the strategy, and re-reads it whenever
 * {@link LibUiScaleService.rootFontPx} changes (a scale preference change
 * fires no resize, so that signal is the only cue), so the estimate tracks
 * the `max(px, rem)` rows the stylesheet draws.
 *
 * @example
 * ```html
 * <cdk-virtual-scroll-viewport
 *   libGridTableVirtualScroll
 *   [rows]="dataSource()"
 *   [rowKey]="rowKeyFn"
 *   [defaultRowHeight]="52"
 *   [debug]="false">
 *   ...
 * </cdk-virtual-scroll-viewport>
 * ```
 */
@Directive({
    selector: 'cdk-virtual-scroll-viewport[libGridTableVirtualScroll]',
    standalone: true,
    providers: [
        {
            provide: VIRTUAL_SCROLL_STRATEGY,
            useFactory: (dir: LibGridTableVirtualScrollDirective<unknown>) => dir._scrollStrategy,
            deps: [forwardRef(() => LibGridTableVirtualScrollDirective)],
        },
    ],
    exportAs: 'libGridTableVirtualScroll',
})
export class LibGridTableVirtualScrollDirective<T> implements OnChanges {
    private readonly document = inject(DOCUMENT);
    private readonly uiScale = inject(LibUiScaleService);

    /** The scroll strategy instance */
    _scrollStrategy = new GridTableVirtualScrollStrategy<T>(DEFAULT_BUFFER_PX, {
        ...DEFAULT_HEIGHT_CONFIG,
        rootFontPx: this.resolveRootFontPx(),
    });

    constructor() {
        // After render, not in a plain effect: the scale service writes
        // `--lib-ui-scale` to <html> from an effect of its own, and the
        // measurement has to see that write. Reading the signal here is what
        // re-runs the measurement when the preference changes.
        afterRenderEffect(() => {
            this.uiScale.rootFontPx();
            const rootFontPx = this.resolveRootFontPx();
            if (rootFontPx !== this._scrollStrategy.getConfig().rootFontPx) {
                this._scrollStrategy.updateConfig({ rootFontPx });
            }
        });
    }

    /**
     * What `1rem` resolves to: measured from the document, which includes a
     * look's rebasing of `<html>` (material's 0.875rem) that the service's
     * figure deliberately leaves out; the service's figure where there is
     * nothing to measure (SSR, jsdom).
     */
    private resolveRootFontPx(): number {
        return measureRootFontPx(this.document) ?? this.uiScale.rootFontPx();
    }

    /** The default row height as it renders, in px (see {@link GridTableVirtualScrollStrategy.getDefaultRowHeight}). */
    getDefaultRowHeight(): number {
        return this._scrollStrategy.getDefaultRowHeight();
    }

    /** The list of table rows */
    @Input()
    set rows(value: T[] | null) {
        if (value) {
            this._scrollStrategy.updateRows(value);
        }
    }

    /** Function to get unique key for each row */
    @Input()
    set rowKey(value: ((row: T) => string | number) | null) {
        if (value) {
            this._scrollStrategy.setRowKey(value);
        }
    }

    /** Function to estimate row height based on row data */
    @Input()
    set rowHeightEstimator(value: RowHeightEstimator<T> | null) {
        this._scrollStrategy.setRowHeightEstimator(value);
    }

    /** Buffer size in pixels beyond the viewport */
    @Input()
    get bufferPx(): number {
        return this._bufferPx;
    }
    set bufferPx(value: NumberInput) {
        this._bufferPx = coerceNumberProperty(value);
    }
    private _bufferPx = DEFAULT_BUFFER_PX;

    /**
     * Default height for single-line rows: design px at a 16px root, scaled
     * to the live root font size before use ({@link scaleDesignPx}). 52 is
     * the stylesheet's `max(52px, 3.25rem)` row; it renders as 65 at a 20px
     * root.
     */
    @Input()
    get defaultRowHeight(): number {
        return this._defaultRowHeight;
    }
    set defaultRowHeight(value: NumberInput) {
        this._defaultRowHeight = coerceNumberProperty(value);
    }
    private _defaultRowHeight = DEFAULT_ROW_HEIGHT;

    /** Height for two-line rows: design px at a 16px root, like `defaultRowHeight` */
    @Input()
    get twoLineRowHeight(): number {
        return this._twoLineRowHeight;
    }
    set twoLineRowHeight(value: NumberInput) {
        this._twoLineRowHeight = coerceNumberProperty(value);
    }
    private _twoLineRowHeight = DEFAULT_TWO_LINE_ROW_HEIGHT;

    /** Enable debug logging */
    @Input()
    set debug(value: boolean) {
        this._scrollStrategy.setDebug(value);
    }

    ngOnChanges(): void {
        this._scrollStrategy.updateConfig({
            defaultRowHeight: this._defaultRowHeight,
            twoLineRowHeight: this._twoLineRowHeight,
            rowPadding: 0,
        });
        this._scrollStrategy.updateBufferSize(this._bufferPx);
    }

    /**
     * Scrolls to a specific row by index.
     */
    scrollToIndex(index: number, behavior: ScrollBehavior = 'auto'): void {
        this._scrollStrategy.scrollToIndex(index, behavior);
    }

    /**
     * Gets the currently visible row index.
     */
    getVisibleRowIndex(): number {
        return this._scrollStrategy.getVisibleRowIndex();
    }

    /**
     * Clears the height cache (call after resize or major content changes).
     */
    clearHeightCache(): void {
        this._scrollStrategy.clearHeightCache();
    }

    /**
     * Invalidates height cache for specific rows (call after row content changes).
     */
    invalidateRowHeights(keys: (string | number)[]): void {
        this._scrollStrategy.invalidateRowHeights(keys);
    }

    /**
     * Manually set height for a specific row (useful for expanded rows).
     */
    setRowHeight(key: string | number, height: number): void {
        this._scrollStrategy.setRowHeight(key, height);
    }
}
