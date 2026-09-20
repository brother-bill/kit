import { computed, Injectable, signal } from '@angular/core';
import type { RowActivationMode, SelectionMode } from './lib-grid-table.types';

/** The modifier keys a selection gesture cares about. */
export interface SelectionModifiers {
    shiftKey: boolean;
    ctrlKey: boolean;
    metaKey: boolean;
}

/**
 * Service to manage selection state for the grid table.
 * Handles single/multi selection, range selection with Shift,
 * toggle selection with Ctrl/Cmd, and keyboard navigation selection.
 *
 * ## What "all" means
 *
 * Every aggregate here — `selectableKeys`, `allSelected`, `someSelected`,
 * `selectAll()` — is scoped to **the rows currently displayed**, i.e. whatever
 * array the grid was last configured with, minus the rows the host says are
 * not selectable. With the windowed transactions query the grid holds one page
 * at a time, so "all" is *the loaded page*, not the whole filtered set. That is
 * deliberate: the header must never claim more than it can deliver, and it can
 * only deliver keys it has rows for. A host that wants whole-set semantics has
 * to own that itself (fetch the id set, drive `selectedKeys` from outside) —
 * the header control will not pretend to.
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

    /**
     * How a pointer/keyboard interaction on a row is interpreted.
     * See {@link RowActivationMode}; the grid mirrors its `rowActivation` input here.
     */
    readonly activationMode = signal<RowActivationMode>('immediate');

    private readonly selectionMode = signal<SelectionMode>('none');
    private readonly rowKeyFn = signal<((row: T) => string | number) | null>(null);
    private readonly rowSelectableFn = signal<((row: T) => boolean) | null>(null);

    /**
     * The rows currently displayed. A signal, not a field: `allSelected` /
     * `someSelected` are read by the header checkbox, and when the row list was
     * a plain field those computeds could latch onto an empty-data early return
     * and never invalidate again — the header then rendered permanently
     * unchecked, which is half of "checking checks everything, unchecking does
     * nothing".
     */
    private readonly rows = signal<T[]>([]);

    /**
     * Keys of the displayed rows the header may claim — selectable rows only.
     * Grouping rows, recurring-stream headers and other non-selectable
     * full-width rows live in the same array and must not be counted, or
     * "all selected" is never reachable and the tri-state never settles.
     */
    readonly selectableKeys = computed<Set<string | number>>(() => {
        const keyFn = this.rowKeyFn();
        if (!keyFn) return new Set<string | number>();
        const selectable = this.rowSelectableFn();
        const keys = new Set<string | number>();
        for (const row of this.rows()) {
            if (!selectable || selectable(row)) keys.add(keyFn(row));
        }
        return keys;
    });

    /** Whether every selectable displayed row is selected. */
    readonly allSelected = computed(() => {
        const target = this.selectableKeys();
        if (target.size === 0) return false;
        const selected = this.selectedKeys();
        for (const key of target) {
            if (!selected.has(key)) return false;
        }
        return true;
    });

    /** Whether some — but not all — selectable displayed rows are selected. */
    readonly someSelected = computed(() => {
        const target = this.selectableKeys();
        if (target.size === 0) return false;
        const selected = this.selectedKeys();
        let any = false;
        let all = true;
        for (const key of target) {
            if (selected.has(key)) any = true;
            else all = false;
        }
        return any && !all;
    });

    /**
     * Configure the selection service with mode, key function, and data.
     * Should be called whenever these values change.
     *
     * @param isRowSelectable Optional predicate matching the grid's
     *   `isRowSelectable` input. Rows it rejects are excluded from select-all,
     *   range selection and the header's tri-state arithmetic.
     */
    configure(
        mode: SelectionMode,
        rowKeyFn: (row: T) => string | number,
        data: T[],
        isRowSelectable?: ((row: T) => boolean) | null,
    ): void {
        this.selectionMode.set(mode);
        this.rowKeyFn.set(rowKeyFn);
        this.rowSelectableFn.set(isRowSelectable ?? null);
        this.rows.set(data);
    }

    /**
     * Update the data source reference.
     * Used when data changes but selection should be preserved.
     */
    updateDataSource(data: T[]): void {
        this.rows.set(data);
        // Clean up selections for rows that no longer exist
        const keyFn = this.rowKeyFn();
        if (keyFn) {
            const validKeys = new Set(data.map(row => keyFn(row)));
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
        if (this.selectionMode() === 'none') return;

        if (this.selectionMode() === 'single') {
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
     * Select every selectable displayed row. See the class doc for what
     * "displayed" means once paging is involved.
     */
    selectAll(): void {
        if (this.selectionMode() !== 'multi') return;
        this.selectedKeys.set(new Set(this.selectableKeys()));
    }

    /**
     * Deselect everything — including any key that is no longer backed by a
     * displayed row. `selectAll()` is scoped to what the header owns;
     * `deselectAll()` deliberately is not, so the two are symmetric from the
     * user's side: whatever the checkbox turned on, it turns back off.
     */
    deselectAll(): void {
        this.selectedKeys.set(new Set());
        this.anchorKey.set(null);
    }

    /**
     * The header checkbox's whole behaviour, in one place.
     *
     * Driven by the checkbox's own new state rather than by a toggle of the
     * current one, which is what makes the tri-state land: a native
     * indeterminate checkbox reports `checked === true` on its next click, so
     * none → all, partial → all and all → none all fall out of this. It is
     * also idempotent, so a duplicated event can never flip the result.
     *
     * Returns the action performed so the grid can report it on
     * `selectionChange`.
     */
    setAllSelected(selected: boolean): 'all' | 'none' {
        if (selected) {
            this.selectAll();
            return 'all';
        }
        this.deselectAll();
        return 'none';
    }

    /** Keys of the rows between two keys inclusive, skipping non-selectable rows. */
    private rangeKeys(toKey: string | number): (string | number)[] | null {
        const keyFn = this.rowKeyFn();
        if (this.selectionMode() !== 'multi' || !keyFn) return null;

        const rows = this.rows();
        const anchor = this.anchorKey() ?? toKey;
        const anchorIndex = rows.findIndex(row => keyFn(row) === anchor);
        const toIndex = rows.findIndex(row => keyFn(row) === toKey);

        if (anchorIndex === -1 || toIndex === -1) return null;

        const [start, end] =
            anchorIndex <= toIndex ? [anchorIndex, toIndex] : [toIndex, anchorIndex];

        const selectable = this.rowSelectableFn();
        return rows
            .slice(start, end + 1)
            .filter(row => !selectable || selectable(row))
            .map(row => keyFn(row));
    }

    /**
     * Select a range from the anchor to the specified key.
     * Used for Shift+Click or Shift+Arrow selection.
     */
    selectRange(toKey: string | number): void {
        const keys = this.rangeKeys(toKey);
        if (!keys) return;

        this.selectedKeys.update(current => {
            const newKeys = new Set(current);
            keys.forEach(key => newKeys.add(key));
            return newKeys;
        });
    }

    /**
     * Select a range exclusively (clear other selections first).
     * Used when Shift+Click should replace the current selection.
     */
    selectRangeExclusive(toKey: string | number): void {
        const keys = this.rangeKeys(toKey);
        if (!keys) return;
        this.selectedKeys.set(new Set(keys));
    }

    /**
     * Check if a row is selected.
     */
    isSelected(rowKey: string | number): boolean {
        return this.selectedKeys().has(rowKey);
    }

    /**
     * Check if all selectable displayed rows are selected.
     */
    isAllSelected(): boolean {
        return this.allSelected();
    }

    /**
     * Check if some but not all selectable displayed rows are selected.
     */
    isSomeSelected(): boolean {
        return this.someSelected();
    }

    /**
     * Two-stage activation, expressed once here instead of as `stopPropagation`
     * scattered through cell templates.
     *
     * Returns true when this interaction belongs to *selection* and must not
     * reach the cell underneath: in `two-stage` mode the first click on an
     * unselected row only selects it, and modifier gestures (Shift range,
     * Ctrl/Cmd toggle) are always selection gestures. Returns false once the
     * row is selected — from then on the cell owns its own clicks.
     *
     * In the default `immediate` mode nothing is ever claimed, so existing
     * consumers keep today's behaviour.
     */
    claimsInteraction(rowKey: string | number, modifiers: SelectionModifiers): boolean {
        if (this.activationMode() !== 'two-stage') return false;
        const mode = this.selectionMode();
        if (mode === 'none') return false;
        if (mode === 'multi' && (modifiers.shiftKey || modifiers.ctrlKey || modifiers.metaKey)) {
            return true;
        }
        return !this.isSelected(rowKey);
    }

    /**
     * Handle a click event with modifier keys.
     * - No modifiers: Select only this row
     * - Shift: Range select from anchor
     * - Ctrl/Cmd: Toggle this row
     */
    handleClick(rowKey: string | number, event: SelectionModifiers): void {
        if (this.selectionMode() === 'none') {
            return;
        }

        // Always update focused row on click (for rowFocus event)
        this.focusedRowKey.set(rowKey);

        // Shift+Click: Range selection
        if (event.shiftKey && this.selectionMode() === 'multi') {
            this.selectRangeExclusive(rowKey);
            return;
        }

        // Ctrl/Cmd+Click: Toggle selection
        if ((event.ctrlKey || event.metaKey) && this.selectionMode() === 'multi') {
            this.toggle(rowKey);
            this.anchorKey.set(rowKey);
            return;
        }

        // Regular click: Select only this row
        this.selectedKeys.set(new Set([rowKey]));
        this.anchorKey.set(rowKey);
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
        if (this.selectionMode() === 'none') return;

        this.focusedRowKey.set(toKey);

        if (shiftKey && this.selectionMode() === 'multi') {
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
        const keyFn = this.rowKeyFn();
        if (!keyFn) return [];

        const selected = this.selectedKeys();
        return this.rows().filter(row => selected.has(keyFn(row)));
    }

    /**
     * Get the index of a row in the data source by its key.
     */
    getRowIndex(rowKey: string | number): number {
        const keyFn = this.rowKeyFn();
        if (!keyFn) return -1;
        return this.rows().findIndex(row => keyFn(row) === rowKey);
    }

    /**
     * Get row key at a specific index.
     */
    getRowKeyAtIndex(index: number): string | number | null {
        const keyFn = this.rowKeyFn();
        const rows = this.rows();
        if (!keyFn || index < 0 || index >= rows.length) {
            return null;
        }
        return keyFn(rows[index]);
    }

    /**
     * Get the row key for the next row (for arrow down navigation).
     */
    getNextRowKey(currentKey: string | number): string | number | null {
        const currentIndex = this.getRowIndex(currentKey);
        if (currentIndex === -1 || currentIndex >= this.rows().length - 1) {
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
