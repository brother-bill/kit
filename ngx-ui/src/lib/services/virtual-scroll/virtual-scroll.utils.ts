/**
 * @license
 * Shared Virtual Scroll Utilities
 *
 * Common utilities for implementing custom VirtualScrollStrategy implementations.
 * Used by both CalendarMonthVirtualScrollStrategy and GridTableVirtualScrollStrategy.
 */

import type { ListRange } from '@angular/cdk/collections';
import type { CdkVirtualScrollViewport } from '@angular/cdk/scrolling';

// ============================================
// Height Cache Types
// ============================================

/**
 * Source of height measurement
 */
export type HeightSource = 'predicted' | 'actual';

/**
 * Cached height information for an item.
 */
export interface HeightCacheEntry {
    /** The calculated or measured height in pixels */
    value: number;
    /** Whether this is a predicted height or actual measured height */
    source: HeightSource;
    /** Optional metadata for validation (e.g., week count, content hash) */
    metadata?: unknown;
}

/**
 * Height cache manager for virtual scroll items.
 * Caches both predicted and actual heights with proper invalidation.
 */
export class VirtualScrollHeightCache {
    private readonly cache = new Map<string | number, HeightCacheEntry>();

    /**
     * Get the cached height for an item.
     * @returns The cached entry or undefined if not cached
     */
    get(key: string | number): HeightCacheEntry | undefined {
        return this.cache.get(key);
    }

    /**
     * Set the height for an item.
     * Only updates if the new value is an actual measurement or no entry exists.
     */
    set(key: string | number, entry: HeightCacheEntry): void {
        const existing = this.cache.get(key);

        // Always allow setting if:
        // 1. No existing entry
        // 2. New entry is actual (real measurement)
        // 3. Existing entry is predicted (can be overwritten)
        if (!existing || entry.source === 'actual' || existing.source === 'predicted') {
            this.cache.set(key, entry);
        }
    }

    /**
     * Check if a key has an actual (measured) height.
     */
    hasActual(key: string | number): boolean {
        const entry = this.cache.get(key);
        return entry?.source === 'actual';
    }

    /**
     * Get the height value, or return a default if not cached.
     */
    getHeight(key: string | number, defaultHeight: number): number {
        return this.cache.get(key)?.value ?? defaultHeight;
    }

    /**
     * Clear all cached heights.
     */
    clear(): void {
        this.cache.clear();
    }

    /**
     * Clear only predicted heights (keep actual measurements).
     */
    clearPredicted(): void {
        for (const [key, entry] of this.cache) {
            if (entry.source === 'predicted') {
                this.cache.delete(key);
            }
        }
    }

    /**
     * Get the number of cached entries.
     */
    get size(): number {
        return this.cache.size;
    }
}

// ============================================
// Range Calculation Utilities
// ============================================

export interface RangeCalculationParams {
    /** Current scroll offset in pixels */
    scrollOffset: number;
    /** Size of the viewport in pixels */
    viewportSize: number;
    /** Total number of items in the data source */
    dataLength: number;
    /** Buffer size in pixels to render beyond viewport */
    bufferPx: number;
    /** Additional item buffer count (added to pixel buffer calculation) */
    itemBuffer?: number;
}

export interface RangeCalculationResult {
    /** The calculated rendered range */
    range: ListRange;
    /** Index of the first item visible in the viewport */
    scrollIndex: number;
    /** Number of items visible in the viewport */
    visibleCount: number;
}

/**
 * Calculate the range of items to render based on scroll position.
 *
 * @param params Calculation parameters
 * @param getItemOffset Function to get the offset for a given item index
 * @param getIndexForOffset Function to get the item index for a given offset
 * @param getItemsInViewport Function to count items in viewport from start index
 */
export function calculateRenderedRange(
    params: RangeCalculationParams,
    getItemOffset: (index: number) => number,
    getIndexForOffset: (offset: number) => number,
    getItemsInViewport: (startIndex: number, viewportSize: number) => number
): RangeCalculationResult {
    const { scrollOffset, viewportSize, dataLength, bufferPx, itemBuffer = 0 } = params;

    // Find the first visible item
    const scrollIndex = getIndexForOffset(scrollOffset);

    // Calculate how many items fit in the viewport
    const visibleCount = getItemsInViewport(scrollIndex, viewportSize);

    // Calculate buffer in terms of items
    // Estimate item height from viewport/visible count
    const avgItemHeight = visibleCount > 0 ? viewportSize / visibleCount : 50;
    const bufferCount = Math.ceil(bufferPx / avgItemHeight) + itemBuffer;

    // Calculate the new range
    const range: ListRange = {
        start: Math.max(0, scrollIndex - bufferCount),
        end: Math.min(dataLength, scrollIndex + visibleCount + bufferCount),
    };

    return { range, scrollIndex, visibleCount };
}

// ============================================
// Scroll Index Hysteresis
// ============================================

export interface HysteresisState {
    /** Last emitted scroll index */
    lastEmittedIndex: number;
    /** Last content offset set */
    lastContentOffset: number;
    /** Last scroll offset processed */
    lastScrollOffset: number;
}

/**
 * Apply hysteresis to scroll index to prevent flickering at item boundaries.
 * Only changes the emitted index if we've scrolled significantly into the new item.
 *
 * @param currentOffset Current scroll offset
 * @param calculatedIndex The calculated index based on offset
 * @param state Current hysteresis state
 * @param getItemOffset Function to get offset for an item index
 * @param getItemHeight Function to get height of an item
 * @param threshold Fraction of item height required to trigger change (default 0.15 = 15%)
 * @returns The index to emit (may be different from calculatedIndex)
 */
export function applyScrollIndexHysteresis(
    currentOffset: number,
    calculatedIndex: number,
    state: HysteresisState,
    getItemOffset: (index: number) => number,
    getItemHeight: (index: number) => number,
    threshold: number = 0.15
): number {
    // On first call, just return the calculated index
    if (state.lastEmittedIndex < 0) {
        return calculatedIndex;
    }

    // If same index, nothing to do
    if (calculatedIndex === state.lastEmittedIndex) {
        return calculatedIndex;
    }

    // Calculate the offset where the calculated index starts
    const indexStartOffset = getItemOffset(calculatedIndex);
    const indexHeight = getItemHeight(calculatedIndex);

    // Require scrolling at least threshold% into the new item before switching
    const hysteresisThreshold = indexHeight * threshold;

    // If scrolling forward (to higher index)
    if (calculatedIndex > state.lastEmittedIndex) {
        // Only switch if we're past the threshold into the new item
        if (currentOffset >= indexStartOffset + hysteresisThreshold) {
            return calculatedIndex;
        }
    } else {
        // If scrolling backward (to lower index)
        const prevIndexStart = getItemOffset(state.lastEmittedIndex);
        // Only switch if we've scrolled back past the threshold
        if (currentOffset < prevIndexStart - hysteresisThreshold) {
            return calculatedIndex;
        }
    }

    return state.lastEmittedIndex;
}

/**
 * Create initial hysteresis state.
 */
export function createHysteresisState(): HysteresisState {
    return {
        lastEmittedIndex: -1,
        lastContentOffset: -1,
        lastScrollOffset: -1,
    };
}

/**
 * Reset hysteresis state.
 */
export function resetHysteresisState(state: HysteresisState): void {
    state.lastEmittedIndex = -1;
    state.lastContentOffset = -1;
    state.lastScrollOffset = -1;
}

// ============================================
// DOM Height Measurement Utilities
// ============================================

export interface DOMHeightMeasurementOptions {
    /** CSS selector or tag name to identify items */
    itemSelector: string;
    /** Attribute name containing the item key/ID */
    keyAttribute: string;
    /** Additional padding to add to measured height (e.g., for margins) */
    additionalPadding?: number;
}

/**
 * Measure heights of rendered items from DOM and update cache.
 *
 * @param wrapper The scroll wrapper element containing rendered items
 * @param cache The height cache to update
 * @param options Measurement options
 * @returns True if any heights were updated
 */
export function measureDOMHeights(
    wrapper: ChildNode | null,
    cache: VirtualScrollHeightCache,
    options: DOMHeightMeasurementOptions
): boolean {
    if (!wrapper) return false;

    const { itemSelector, keyAttribute, additionalPadding = 0 } = options;
    const nodes = wrapper.childNodes;
    let cacheUpdated = false;

    for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i] as HTMLElement;

        // Check if the node matches our item selector
        if (node?.nodeType === Node.ELEMENT_NODE && node.matches?.(itemSelector)) {
            const key = node.getAttribute(keyAttribute);

            if (key !== null) {
                // Update if we don't have an actual measurement yet
                if (!cache.hasActual(key)) {
                    const rectHeight = node.getBoundingClientRect().height;

                    if (rectHeight > 0) {
                        // Add padding (for margins not included in getBoundingClientRect)
                        const height = rectHeight + additionalPadding;

                        cache.set(key, {
                            value: height,
                            source: 'actual',
                        });

                        cacheUpdated = true;
                    }
                }
            }
        }
    }

    return cacheUpdated;
}

// ============================================
// Viewport Utilities
// ============================================

/**
 * Check if a range update is significant enough to apply.
 * Helps prevent jitter from small oscillations.
 */
export function isSignificantRangeChange(
    currentRange: ListRange,
    newRange: ListRange,
    currentOffset: number,
    newOffset: number,
    offsetThreshold: number = 20
): { shouldUpdateRange: boolean; shouldUpdateOffset: boolean } {
    const rangeStartChanged = newRange.start !== currentRange.start;
    const rangeEndChanged = newRange.end !== currentRange.end;

    // Only update offset if the change is significant
    const offsetDiff = Math.abs(newOffset - currentOffset);
    const shouldUpdateOffset = currentOffset < 0 || offsetDiff > offsetThreshold;

    return {
        shouldUpdateRange: rangeStartChanged || rangeEndChanged,
        shouldUpdateOffset: rangeStartChanged && shouldUpdateOffset,
    };
}

/**
 * Update viewport with new rendered range and offset.
 */
export function updateViewportRange(
    viewport: CdkVirtualScrollViewport,
    range: ListRange,
    contentOffset: number,
    state: HysteresisState
): void {
    viewport.setRenderedRange(range);
    viewport.setRenderedContentOffset(contentOffset);
    state.lastContentOffset = contentOffset;
}
