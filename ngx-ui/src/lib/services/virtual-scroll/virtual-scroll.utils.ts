/**
 * @license
 * Shared Virtual Scroll Utilities
 *
 * Common utilities for implementing custom VirtualScrollStrategy implementations.
 * Used by both CalendarMonthVirtualScrollStrategy and GridTableVirtualScrollStrategy.
 */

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
    threshold = 0.15,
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
