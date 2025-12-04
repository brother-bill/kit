import { computed, Injectable, signal } from '@angular/core';
import type { SelectionMode } from './lib-grid-table.types';

/**
 * Service to manage selection state for the grid table.
 * Handles single/multi selection, range selection with Shift,
 * toggle selection with Ctrl/Cmd, and keyboard navigation selection.
 */
@Injectable()
export class LibGridTableSelectionService<T = unknown> {
    /** Set of currently selected row keys */
    readonly selectedKeys = signal<Set<string | number>>(new Set());

    /** Anchor key for range selection (the starting point) */
    readonly anchorKey = signal<string | number | null>(null);

    /** Currently focused row key */
    readonly focusedRowKey = signal<string | number | null>(null);

    /** Currently focused column index */
    readonly focusedColIndex = signal<number>(0);

    /** Whether any rows are selected */
    readonly hasSelection = computed(() => this.selectedKeys().size > 0);

    /** Number of selected rows */
    readonly selectionCount = computed(() => this.selectedKeys().size);

    private selectionMode: SelectionMode = 'none';
    private rowKeyFn: ((row: T) => string | number) | null = null;
    private dataSource: T[] = [];

    /**
     * Configure the selection service with mode, key function, and data.
     * Should be called whenever these values change.
     */
    configure(
        mode: SelectionMode,
        rowKeyFn: (row: T) => string | number,
        data: T[],
    ): void {
        this.selectionMode = mode;
        this.rowKeyFn = rowKeyFn;
        this.dataSource = data;
    }

    /**
     * Update the data source reference.
     * Used when data changes but selection should be preserved.
     */
    updateDataSource(data: T[]): void {
        this.dataSource = data;
        // Clean up selections for rows that no longer exist
        if (this.rowKeyFn) {
            const validKeys = new Set(data.map(row => this.rowKeyFn!(row)));
            this.selectedKeys.update(keys => {
                const newKeys = new Set<string | number>();
                keys.forEach(key => {
                    if (validKeys.has(key)) {
                        newKeys.add(key);
                    }
                });
                return newKeys;
            });
        }
    }

    /**
     * Select a single row by key.
     * In single mode, clears previous selection.
     * In multi mode, adds to selection.
     */
    select(rowKey: string | number): void {
        if (this.selectionMode === 'none') return;

        if (this.selectionMode === 'single') {
            this.selectedKeys.set(new Set([rowKey]));
        } else {
            this.selectedKeys.update(keys => {
                const newKeys = new Set(keys);
                newKeys.add(rowKey);
                return newKeys;
            });
        }
        this.anchorKey.set(rowKey);
    }

    /**
     * Deselect a row by key.
     */
    deselect(rowKey: string | number): void {
        this.selectedKeys.update(keys => {
            const newKeys = new Set(keys);
            newKeys.delete(rowKey);
            return newKeys;
        });
    }

    /**
     * Toggle selection state of a row.
     */
    toggle(rowKey: string | number): void {
        if (this.isSelected(rowKey)) {
            this.deselect(rowKey);
        } else {
            this.select(rowKey);
        }
    }

    /**
     * Select all rows in the data source.
     */
    selectAll(): void {
        if (this.selectionMode !== 'multi' || !this.rowKeyFn) return;

        const allKeys = new Set(this.dataSource.map(row => this.rowKeyFn!(row)));
        this.selectedKeys.set(allKeys);
    }

    /**
     * Deselect all rows.
     */
    deselectAll(): void {
        this.selectedKeys.set(new Set());
        this.anchorKey.set(null);
    }

    /**
     * Select a range from the anchor to the specified key.
     * Used for Shift+Click or Shift+Arrow selection.
     */
    selectRange(toKey: string | number): void {
        if (this.selectionMode !== 'multi' || !this.rowKeyFn) return;

        const anchor = this.anchorKey() ?? toKey;
        const anchorIndex = this.dataSource.findIndex(
            row => this.rowKeyFn!(row) === anchor,
        );
        const toIndex = this.dataSource.findIndex(
            row => this.rowKeyFn!(row) === toKey,
        );

        if (anchorIndex === -1 || toIndex === -1) return;

        const [start, end] =
            anchorIndex <= toIndex
                ? [anchorIndex, toIndex]
                : [toIndex, anchorIndex];

        const rangeKeys = this.dataSource
            .slice(start, end + 1)
            .map(row => this.rowKeyFn!(row));

        this.selectedKeys.update(keys => {
            const newKeys = new Set(keys);
            rangeKeys.forEach(key => newKeys.add(key));
            return newKeys;
        });
    }

    /**
     * Select a range exclusively (clear other selections first).
     * Used when Shift+Click should replace the current selection.
     */
    selectRangeExclusive(toKey: string | number): void {
        if (this.selectionMode !== 'multi' || !this.rowKeyFn) return;

        const anchor = this.anchorKey() ?? toKey;
        const anchorIndex = this.dataSource.findIndex(
            row => this.rowKeyFn!(row) === anchor,
        );
        const toIndex = this.dataSource.findIndex(
            row => this.rowKeyFn!(row) === toKey,
        );

        if (anchorIndex === -1 || toIndex === -1) return;

        const [start, end] =
            anchorIndex <= toIndex
                ? [anchorIndex, toIndex]
                : [toIndex, anchorIndex];

        const rangeKeys = this.dataSource
            .slice(start, end + 1)
            .map(row => this.rowKeyFn!(row));

        this.selectedKeys.set(new Set(rangeKeys));
    }

    /**
     * Check if a row is selected.
     */
    isSelected(rowKey: string | number): boolean {
        return this.selectedKeys().has(rowKey);
    }

    /**
     * Check if all rows are selected.
     */
    isAllSelected(): boolean {
        if (!this.rowKeyFn || this.dataSource.length === 0) return false;
        return this.dataSource.every(row =>
            this.selectedKeys().has(this.rowKeyFn!(row)),
        );
    }

    /**
     * Check if some but not all rows are selected.
     */
    isSomeSelected(): boolean {
        if (!this.rowKeyFn || this.dataSource.length === 0) return false;
        const selected = this.selectedKeys();
        const someSelected = this.dataSource.some(row =>
            selected.has(this.rowKeyFn!(row)),
        );
        return someSelected && !this.isAllSelected();
    }

    /**
     * Handle a click event with modifier keys.
     * - No modifiers: Select only this row
     * - Shift: Range select from anchor
     * - Ctrl/Cmd: Toggle this row
     */
    handleClick(
        rowKey: string | number,
        event: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean },
    ): void {
        console.log('[selection-service] handleClick', { rowKey, event, selectionMode: this.selectionMode });

        if (this.selectionMode === 'none') {
            console.log('[selection-service] skipping - selectionMode is none');
            return;
        }

        // Always update focused row on click (for rowFocus event)
        this.focusedRowKey.set(rowKey);

        // Shift+Click: Range selection
        if (event.shiftKey && this.selectionMode === 'multi') {
            console.log('[selection-service] calling selectRangeExclusive');
            this.selectRangeExclusive(rowKey);
            console.log('[selection-service] after selectRangeExclusive, selectedKeys:', Array.from(this.selectedKeys()));
            return;
        }

        // Ctrl/Cmd+Click: Toggle selection
        if (
            (event.ctrlKey || event.metaKey) &&
            this.selectionMode === 'multi'
        ) {
            console.log('[selection-service] calling toggle');
            this.toggle(rowKey);
            this.anchorKey.set(rowKey);
            console.log('[selection-service] after toggle, selectedKeys:', Array.from(this.selectedKeys()));
            return;
        }

        // Regular click: Select only this row
        console.log('[selection-service] regular click - selecting single row');
        this.selectedKeys.set(new Set([rowKey]));
        this.anchorKey.set(rowKey);
        console.log('[selection-service] after set, selectedKeys:', Array.from(this.selectedKeys()));
    }

    /**
     * Handle keyboard navigation.
     * - Arrow without Shift: Select only the new row
     * - Arrow with Shift: Extend selection range
     */
    handleNavigation(
        fromKey: string | number | null,
        toKey: string | number,
        shiftKey: boolean,
    ): void {
        if (this.selectionMode === 'none') return;

        this.focusedRowKey.set(toKey);

        if (shiftKey && this.selectionMode === 'multi') {
            // Extend selection range
            this.selectRange(toKey);
        } else {
            // Select only the new row
            this.selectedKeys.set(new Set([toKey]));
            this.anchorKey.set(toKey);
        }
    }

    /**
     * Set the focus position without affecting selection.
     * Used for keyboard navigation in selection mode 'none'.
     * Optimized to only update signals when values actually change.
     */
    setFocus(rowKey: string | number, colIndex: number): void {
        // Only update if values changed to prevent unnecessary signal updates
        if (this.focusedRowKey() !== rowKey) {
            this.focusedRowKey.set(rowKey);
        }
        if (this.focusedColIndex() !== colIndex) {
            this.focusedColIndex.set(colIndex);
        }
    }

    /**
     * Get selected rows from the data source.
     */
    getSelectedRows(): T[] {
        if (!this.rowKeyFn) return [];

        const selected = this.selectedKeys();
        return this.dataSource.filter(row =>
            selected.has(this.rowKeyFn!(row)),
        );
    }

    /**
     * Get the index of a row in the data source by its key.
     */
    getRowIndex(rowKey: string | number): number {
        if (!this.rowKeyFn) return -1;
        return this.dataSource.findIndex(
            row => this.rowKeyFn!(row) === rowKey,
        );
    }

    /**
     * Get row key at a specific index.
     */
    getRowKeyAtIndex(index: number): string | number | null {
        if (!this.rowKeyFn || index < 0 || index >= this.dataSource.length) {
            return null;
        }
        return this.rowKeyFn(this.dataSource[index]);
    }

    /**
     * Get the row key for the next row (for arrow down navigation).
     */
    getNextRowKey(currentKey: string | number): string | number | null {
        const currentIndex = this.getRowIndex(currentKey);
        if (currentIndex === -1 || currentIndex >= this.dataSource.length - 1) {
            return null;
        }
        return this.getRowKeyAtIndex(currentIndex + 1);
    }

    /**
     * Get the row key for the previous row (for arrow up navigation).
     */
    getPreviousRowKey(currentKey: string | number): string | number | null {
        const currentIndex = this.getRowIndex(currentKey);
        if (currentIndex <= 0) {
            return null;
        }
        return this.getRowKeyAtIndex(currentIndex - 1);
    }

    /**
     * Reset all selection state.
     */
    reset(): void {
        this.selectedKeys.set(new Set());
        this.anchorKey.set(null);
        this.focusedRowKey.set(null);
        this.focusedColIndex.set(0);
    }
}
