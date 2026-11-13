import { _IdGenerator } from '@angular/cdk/a11y';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { injectOptionalTranslate } from '../../../providers/optional-translate';
import { CdkVirtualForOf, CdkVirtualScrollViewport } from '@angular/cdk/scrolling';
import { NgTemplateOutlet } from '@angular/common';
import {
    afterRenderEffect,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    input,
    model,
    output,
    signal,
    type TemplateRef,
    untracked,
    viewChild,
    ViewEncapsulation,
} from '@angular/core';
import { MenuTrigger } from '@angular/aria/menu';
import { LibCheckboxComponent } from '../lib-checkbox/lib-checkbox.component';
import { LibIconComponent } from '../lib-icon/lib-icon.component';
import { LibProgressBarComponent } from '../lib-progress-bar/lib-progress-bar.component';
import { LibMenuComponent } from '../lib-menu/lib-menu.component';
import type { LibMenuItem, LibMenuClickEvent } from '../lib-menu/lib-menu.types';
import { LibGridTableHeaderComponent } from './lib-grid-table-header.component';
import {
    LibGridTableVirtualScrollDirective,
    type RowHeightEstimator,
} from './lib-grid-table-scroll-strategy';
import { LibGridTableSelectionService } from './lib-grid-table-selection.service';
import { LibCellEditPanelRegistry } from '../lib-editable-cell/lib-cell-edit-panel-registry.service';
import type {
    ColumnSortDirection,
    GridTableBulkAction,
    GridTableCellContext,
    GridTableColumnDef,
    GridTableEditEvent,
    GridTableEditState,
    GridTableFocusChange,
    GridTableFullWidthRowContext,
    GridTableHeaderActionEvent,
    GridTableSelectionChange,
    GridTableSortChange,
    RowActivationMode,
    SelectionMode,
} from './lib-grid-table.types';

/**
 * Accessible virtualized grid table component.
 *
 * Features:
 * - Virtual scrolling for large datasets
 * - Full keyboard navigation (arrow keys, Tab to exit)
 * - Row-based multi-selection with checkboxes
 * - Shift+click/arrow for range selection
 * - Ctrl/Cmd+click to toggle individual rows
 * - Sortable column headers
 * - Editable cells with Enter/Space or double-click activation
 * - Bulk actions menu
 *
 * @example
 * ```html
 * <lib-grid-table
 *   [dataSource]="data"
 *   [columns]="columns"
 *   [rowKey]="getRowId"
 *   selectionMode="multi"
 *   [rowHeight]="52"
 *   viewportHeight="100%"
 *   (selectionChange)="onSelectionChange($event)"
 *   (cellEdit)="onCellEdit($event)">
 * </lib-grid-table>
 * ```
 */
@Component({
    selector: 'lib-grid-table',
    standalone: true,
    imports: [
        NgTemplateOutlet,
        LibCheckboxComponent,
        LibIconComponent,
        LibProgressBarComponent,
        LibGridTableHeaderComponent,
        CdkVirtualScrollViewport,
        CdkVirtualForOf,
        LibGridTableVirtualScrollDirective,
        MenuTrigger,
        LibMenuComponent,
    ],
    templateUrl: './lib-grid-table.component.html',
    styleUrls: ['./lib-grid-table.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    providers: [LibGridTableSelectionService],
    host: {
        class: 'lib-grid-table-host',
    },
})
export class LibGridTableComponent<T> {
    // ==================== Required Inputs ====================

    /** Data source for the table rows */
    readonly dataSource = input.required<T[]>();

    /** Column definitions */
    readonly columns = input.required<GridTableColumnDef<T>[]>();

    /** Function to get unique key for each row */
    readonly rowKey = input.required<(row: T) => string | number>();

    // ==================== Selection Inputs ====================

    /** Selection mode: none, single, or multi */
    readonly selectionMode = input<SelectionMode>('none');

    /** Whether range selection with Shift is enabled */
    readonly enableRangeSelection = input<boolean>(true);

    /** Two-way bound set of selected row keys */
    readonly selectedKeys = model<Set<string | number>>(new Set());

    /**
     * How a click / Enter / Space on a row is interpreted. Defaults to
     * `immediate`, which is what every consumer had before two-stage existed;
     * see {@link RowActivationMode}.
     */
    readonly rowActivation = input<RowActivationMode>('immediate');

    // ==================== Display Inputs ====================

    /** Whether data is loading */
    readonly loading = input<boolean>(false);

    /** Message shown when there is no data */
    readonly emptyMessage = input<string>('No data');

    /**
     * Default row height for the virtual scroller: design px at a 16px root,
     * default 52, the stylesheet's `max(52px, 3.25rem)` row. The grid scales
     * it to what `1rem` resolves to on the page before laying rows out, and
     * again whenever `LibUiScaleService.rootFontPx` changes, so at a 20px
     * root (a 1.25 scale) a 52 row is laid out at 65px, the height the CSS
     * draws; below 16px the px floor holds on both sides. Pass the figure
     * your rows measure at a 16px root, never one you already multiplied by
     * the root font: that would scale it twice. Rows an estimator sizes, and
     * every measured row, are left alone (see {@link RowHeightEstimator}).
     */
    readonly rowHeight = input<number>(52);

    /**
     * Function to estimate row height based on row data.
     * Return null or undefined to use the default rowHeight.
     * Use this for variable-height rows (e.g., multi-line content, expandable rows).
     * A returned number is the px the row will render at and is used as is,
     * not scaled with the root font like `rowHeight`; the measured height
     * replaces it once the row renders.
     *
     * @example
     * ```ts
     * rowHeightEstimator = (row: Transaction, index: number) => {
     *   if (row.hasExpandedContent) return 120;
     *   if (row.description?.length > 100) return 72; // Two-line row
     *   return null; // Use default
     * };
     * ```
     */
    readonly rowHeightEstimator = input<RowHeightEstimator<T> | null>(null);

    /** Buffer size in pixels beyond the viewport for virtual scrolling */
    readonly virtualScrollBuffer = input<number>(1000);

    /** Enable debug logging for virtual scroll performance */
    readonly virtualScrollDebug = input<boolean>(false);

    /**
     * Size of the template cache for virtual scrolling.
     * Higher values improve scroll performance but use more memory.
     * Default is 100 (CDK default is 20).
     */
    readonly templateCacheSize = input<number>(100);

    /** Viewport height for virtual scrolling (e.g., '400px', '100%', 'calc(100vh - 200px)') */
    readonly viewportHeight = input<string>('400px');

    /** ARIA label for the grid */
    readonly ariaLabel = input<string | null>(null);

    /** ID of element that labels the grid */
    readonly ariaLabelledby = input<string | null>(null);

    // ==================== Bulk Actions ====================

    /** Bulk action definitions for the actions menu */
    readonly bulkActions = input<GridTableBulkAction<T>[]>([]);

    // ==================== Full-Width Rows ====================

    /** Function to determine if a row should span all columns */
    readonly isFullWidthRow = input<((row: T) => boolean) | null>(null);

    /** Template for rendering full-width rows */
    readonly fullWidthRowTemplate = input<TemplateRef<GridTableFullWidthRowContext<T>> | null>(
        null,
    );

    /** CSS class(es) applied to full-width rows */
    readonly fullWidthRowClass = input<string | ((row: T) => string)>('');

    /** Function to determine if a row can be selected (for checkbox visibility) */
    readonly isRowSelectable = input<((row: T) => boolean) | null>(null);

    // ==================== Expandable Rows ====================

    /**
     * Template to render below a row when expanded.
     *
     * The row itself carries no `aria-expanded`: ARIA allows it on a row only
     * in a treegrid, and this table is a grid. A control in the row that
     * toggles the detail carries `aria-expanded` and `aria-controls` itself
     * (tt-budget's split-count button does). The detail row is rendered
     * directly after its row, so it is the next row a screen reader reaches.
     */
    readonly expandedRowTemplate = input<TemplateRef<GridTableCellContext<T>> | null>(null);

    /** Two-way bound set of expanded row keys */
    readonly expandedRowKeys = model<Set<string | number>>(new Set());

    /** Whether clicking a row toggles its expansion */
    readonly expandRowOnClick = input<boolean>(false);

    // ==================== Header Actions ====================

    /**
     * Id of the column whose header popup is open, or null. Drives the
     * header button's `aria-expanded` (see `GridTableColumnDef.headerAction`);
     * the host owns the popup, so the host says when it is open.
     */
    readonly expandedHeaderId = input<string | null>(null);

    // ==================== Outputs ====================

    /** Emitted when selection changes */
    readonly selectionChange = output<GridTableSelectionChange<T>>();

    /** Emitted when sort changes */
    readonly sortChange = output<GridTableSortChange>();

    /** Emitted when a cell is edited */
    readonly cellEdit = output<GridTableEditEvent<T>>();

    /** Emitted when a row gains focus (for details panel) */
    readonly rowFocus = output<T>();

    /**
     * Emitted when a header with a `headerAction` is activated — click,
     * Enter or Space. Open the popup against `anchor`.
     */
    readonly headerAction = output<GridTableHeaderActionEvent<T>>();

    // ==================== View Children ====================

    /** Reference to CDK virtual scroll viewport for programmatic scrolling */
    private readonly viewport = viewChild<CdkVirtualScrollViewport>('virtualViewport');

    /** Reference to the virtual scroll directive for height cache management */
    private readonly virtualScrollDirective =
        viewChild<LibGridTableVirtualScrollDirective<T>>('virtualScroll');

    /** Reference to the header scroll wrapper for synchronized horizontal scrolling */
    private readonly headerScrollWrapper =
        viewChild<ElementRef<HTMLElement>>('headerScrollWrapper');

    /** Emitted when focus changes within the grid */
    readonly focusChange = output<GridTableFocusChange>();

    // ==================== Content Children ====================

    /** Optional empty state template */
    readonly emptyTemplate = contentChild<TemplateRef<unknown>>('emptyTemplate');

    // ==================== Injected Dependencies ====================

    protected readonly selectionService = inject(LibGridTableSelectionService<T>);
    private readonly idGenerator = inject(_IdGenerator);
    private readonly elementRef = inject(ElementRef);
    private readonly destroyRef = inject(DestroyRef);
    /** The single open cell editor (lib-object-cell, lib-currency-cell, lib-date-cell…) */
    private readonly cellEditors = inject(LibCellEditPanelRegistry);

    // ==================== Internal State ====================

    /** Unique ID for the grid */
    protected readonly gridId = this.idGenerator.getId('lib-grid-table-');

    /** The header row, claimed by the grid through aria-owns (it is in another table). */
    protected readonly headerRowId = this.idGenerator.getId('lib-grid-table-header-row-');

    /** The body rowgroup, listed after the header row in aria-owns to keep it second. */
    protected readonly bodyRowGroupId = this.idGenerator.getId('lib-grid-table-body-');

    // ==================== Performance Optimizations ====================
    //
    // PROBLEM: Angular Aria Grid's signal-based architecture causes excessive
    // change detection in zoneless Angular apps:
    // - pointermove: Fires ~40x/sec on hover, each triggering change detection
    // - keydown: Each navigation updates multiple signals, triggering cascading effects
    // - focusin: Updates isFocused/hasBeenFocused signals on every focus change
    //
    // SOLUTION: Intercept these events before they reach Angular's handlers and
    // implement lightweight alternatives using direct DOM manipulation.
    //
    // TRADE-OFFS:
    // - Row selection only updates on interaction (click, Enter), not during navigation
    // - We lose Angular Aria Grid's built-in range selection during keyboard nav
    // - We lose widget activation/deactivation during keyboard nav (Enter to edit)
    // - We must manually maintain roving tabindex
    // - Angular Aria Grid still handles: click selection, ARIA attributes, initial focus
    //
    // =========================================================================

    private isNavigating = false;

    /** Tracks the desired column index for navigation through full-width rows */
    private desiredColumnIndex = 0;

    /**
     * True once the `selectedKeys` model has been copied into the service at
     * least once. Until then the Service → Model effect must not propagate an
     * empty service selection outward (see the effect for the full story).
     */
    private modelSyncedIntoService = false;

    /**
     * Bumped whenever the virtual scroller swaps the rendered row window, so
     * the tab-order pass below re-runs for recycled rows.
     */
    private readonly renderedRowsTick = signal(0);

    // ==================== Drag Selection State ====================
    //
    // Drag selection allows users to click and drag to select multiple rows.
    // Works by tracking pointer events and selecting all rows the pointer passes over.
    //

    /** Whether a drag selection operation is in progress */
    private isDragSelecting = false;

    /** The row key where drag selection started (anchor for range) */
    private dragStartKey: string | number | null = null;

    /** Set of row keys selected during current drag operation */
    private dragSelectedKeys = new Set<string | number>();

    /** Whether the user has actually moved during drag (vs just clicking) */
    private hasDragged = false;

    /** Flag to skip click event after drag selection ends (click fires after pointerup) */
    private skipNextClick = false;

    /** Starting position for drag threshold calculation */
    private dragStartPosition: { x: number; y: number } | null = null;

    /** Minimum pixels to move before drag selection activates (prevents accidental drags) */
    private readonly DRAG_THRESHOLD = 5;

    /**
     * Sets up native event interceptors that run before Angular's handlers.
     * Uses capturing phase to intercept events before they bubble to Angular.
     */
    private setupEventInterceptors(): void {
        // Add listeners to HOST element so we intercept BEFORE events reach
        // the table where Angular Aria Grid's handlers are attached.
        const hostElement = this.elementRef.nativeElement;

        // TWO-STAGE ACTIVATION (rowActivation="two-stage").
        //
        // Both listeners sit on the host in the CAPTURE phase, which is the
        // whole point: the selection model decides whether an interaction is
        // stage 1 (select this row, nothing else) before the event has any
        // chance to reach a cell. Cell templates stay free of
        // `stopPropagation` — they never learn that two-stage exists.
        hostElement.addEventListener(
            'pointerdown',
            (event: PointerEvent) => {
                if (event.button !== 0) return;
                const claim = this.resolveTwoStageTarget(event);
                if (claim?.claimed) {
                    // Stop the press from focusing an editor / opening a picker
                    // in the cell underneath. The click handler below still
                    // fires and performs the selection.
                    event.preventDefault();
                }
            },
            { capture: true },
        );

        hostElement.addEventListener(
            'click',
            (event: MouseEvent) => {
                if (this.rowActivation() !== 'two-stage') return;

                // A drag selection already decided this; swallow its trailing click.
                if (this.skipNextClick) {
                    this.skipNextClick = false;
                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }

                const claim = this.resolveTwoStageTarget(event);
                if (!claim) return;

                if (claim.claimed) {
                    event.preventDefault();
                    event.stopPropagation();
                    // Stage 1 on another row: whatever editor was open closes.
                    this.cellEditors.dismiss();
                    this.selectionService.handleClick(claim.key, event);
                    this.emitSelectionChange(this.clickAction(event), claim.row);
                    // pointerdown's preventDefault suppressed the native focus
                    // move, so place the roving tab stop on the clicked cell
                    // ourselves — the row has to stay reachable by keyboard.
                    this.moveRovingFocusTo(claim.cell, claim.rowElement);
                    return;
                }

                // Stage 2: the row is already selected, so the cell owns this
                // click. Row-level expansion still applies for non-interactive
                // targets (mobile: first tap selects, second tap expands).
                const target = event.target as HTMLElement;
                const onWidget =
                    target.closest('button') ?? target.closest('input') ?? target.closest('a');
                if (!onWidget && this.expandRowOnClick() && this.expandedRowTemplate()) {
                    this.toggleRowExpansion(claim.key);
                }
            },
            { capture: true },
        );

        // POINTERDOWN: Record start position for potential drag.
        // We DON'T capture the pointer yet - let the event continue normally
        // so inputs can focus, buttons can click, etc.
        // Drag only activates after moving beyond DRAG_THRESHOLD pixels.
        hostElement.addEventListener(
            'pointerdown',
            (event: PointerEvent) => {
                // Only handle left click in multi-select mode without modifier keys
                if (event.button !== 0 || this.selectionMode() !== 'multi') return;
                if (!this.enableRangeSelection()) return;
                // Let Shift+click and Ctrl+click be handled by normal click handler
                if (event.shiftKey || event.ctrlKey || event.metaKey) return;

                // Don't start drag from checkboxes (they have their own selection logic)
                const target = event.target as HTMLElement;
                if (target.closest('lib-checkbox')) return;

                // Find the row under the pointer
                const row = target.closest('tr[data-row-index]') as HTMLElement | null;
                if (!row) return;

                const rowIndex = parseInt(row.getAttribute('data-row-index')!, 10);
                const data = this.dataSource();
                if (rowIndex < 0 || rowIndex >= data.length) return;

                const rowData = data[rowIndex];
                if (!this.checkIsRowSelectable(rowData)) return;

                const key = this.rowKey()(rowData);

                // Record start position - DON'T capture pointer yet
                // Let normal element behavior happen (input focus, etc.)
                this.isDragSelecting = true;
                this.dragStartKey = key;
                this.dragStartPosition = { x: event.clientX, y: event.clientY };
                this.hasDragged = false;
                this.dragSelectedKeys.clear();

                // DON'T capture pointer here - wait until threshold is exceeded
                // DON'T prevent default - let inputs focus normally
            },
            { capture: true },
        );

        // POINTERMOVE: Activate drag selection after moving beyond threshold.
        // Also blocks events when not dragging to prevent unnecessary change detection.
        hostElement.addEventListener(
            'pointermove',
            (event: PointerEvent) => {
                const isDragging = this.enableRangeSelection() && event.buttons !== 0;

                if (!isDragging) {
                    event.stopPropagation();
                    return;
                }

                // Check if we're in potential drag state
                if (this.isDragSelecting && this.dragStartKey !== null && this.dragStartPosition) {
                    // Check if we've moved beyond threshold
                    const dx = event.clientX - this.dragStartPosition.x;
                    const dy = event.clientY - this.dragStartPosition.y;
                    const distance = Math.sqrt(dx * dx + dy * dy);

                    // If not yet past threshold, don't activate drag
                    if (distance < this.DRAG_THRESHOLD && !this.hasDragged) {
                        return;
                    }

                    // First time past threshold - capture pointer and blur active element
                    if (!this.hasDragged) {
                        hostElement.setPointerCapture(event.pointerId);
                        // Blur any focused input to prevent text selection interference
                        if (document.activeElement instanceof HTMLElement) {
                            document.activeElement.blur();
                        }
                    }

                    const elementUnderPointer = document.elementFromPoint(
                        event.clientX,
                        event.clientY,
                    );
                    const row = elementUnderPointer?.closest(
                        'tr[data-row-index]',
                    ) as HTMLElement | null;

                    if (row) {
                        const rowIndex = parseInt(row.getAttribute('data-row-index')!, 10);
                        const data = this.dataSource();

                        if (rowIndex >= 0 && rowIndex < data.length) {
                            const rowData = data[rowIndex];

                            if (this.checkIsRowSelectable(rowData)) {
                                const key = this.rowKey()(rowData);

                                // Mark as dragged and update selection
                                this.hasDragged = true;
                                // Set anchor on first drag movement
                                this.selectionService.anchorKey.set(this.dragStartKey);
                                // Select range from start to current row
                                this.selectionService.selectRangeExclusive(key);
                                this.selectionService.setFocus(key, this.desiredColumnIndex);
                            }
                        }
                    }
                }
            },
            { capture: true },
        );

        // POINTERUP: Only emit and skip click if we actually dragged.
        hostElement.addEventListener(
            'pointerup',
            (event: PointerEvent) => {
                if (this.isDragSelecting) {
                    if (hostElement.hasPointerCapture(event.pointerId)) {
                        hostElement.releasePointerCapture(event.pointerId);
                    }

                    // Only emit and skip click if we actually dragged past threshold
                    if (this.hasDragged) {
                        const selectedKeys = this.selectionService.selectedKeys();
                        if (selectedKeys.size > 0) {
                            this.emitSelectionChange('range');
                        }
                        // Skip the click that follows - we already handled selection
                        this.skipNextClick = true;
                    }
                    // If we didn't drag past threshold, let normal click handler work

                    // Reset drag state
                    this.isDragSelecting = false;
                    this.dragStartKey = null;
                    this.dragStartPosition = null;
                    this.hasDragged = false;
                    this.dragSelectedKeys.clear();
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
                    this.dragStartKey = null;
                    this.dragStartPosition = null;
                    this.hasDragged = false;
                    this.dragSelectedKeys.clear();
                }
            },
            { capture: true },
        );

        // FOCUSIN/FOCUS: Block during navigation to prevent Angular Aria Grid processing.
        // Also intercept focus entering the grid from outside to redirect to proper cell.
        hostElement.addEventListener(
            'focusin',
            (event: FocusEvent) => {
                if (this.isNavigating) {
                    event.stopPropagation();
                    return;
                }

                const target = event.target as HTMLElement;
                const relatedTarget = event.relatedTarget as HTMLElement | null;

                // Check if focus came from outside the grid
                // Note: Portaled menus (lib-menu) are moved to document.body, so relatedTarget
                // from menu items won't be contained in hostElement even though the menu was
                // triggered from inside the grid
                const cameFromOutside = !relatedTarget || !hostElement.contains(relatedTarget);

                // When focus enters the grid table itself, move to the appropriate cell
                if (target.tagName === 'TABLE' && target.getAttribute('role') === 'grid') {
                    this.handleGridTableFocusin(target, event);
                    return;
                }

                // When focus lands on an element that's inside a cell (e.g., button, checkbox),
                // check if we should focus the containing cell instead
                if (!target.matches('td, th')) {
                    const containingCell = target.closest('td, th') as HTMLElement | null;

                    // A header popup trigger or tabindex="-1" header button
                    // (sort, filter) is never a native tab stop (the th holds
                    // it), so focus arriving on it is always deliberate: grid
                    // navigation, a pointer press, or its popup handing focus
                    // back on close. relatedTarget is then null or an element
                    // outside the grid, and must not read as "Tab from outside"
                    // and be redirected to the first header. Its th becomes the
                    // header's tab stop.
                    if (
                        containingCell?.tagName === 'TH' &&
                        hostElement.contains(containingCell) &&
                        (LibGridTableComponent.isPopupTrigger(target) ||
                            target.matches('button[tabindex="-1"]'))
                    ) {
                        this.takeHeaderTabStop(containingCell);
                        return;
                    }

                    // Check if focus came from a portaled menu (menu items have role="menuitem")
                    // Menus use lib-menu which portals to document.body, so relatedTarget won't be
                    // inside the grid even though the menu was triggered from within the grid.
                    const cameFromMenu =
                        relatedTarget?.getAttribute('role') === 'menuitem' ||
                        relatedTarget?.closest('[role="menu"]') !== null;

                    // Check if focus came from a CDK overlay panel (edit panels, dialogs)
                    // CDK overlays are rendered in .cdk-overlay-container which is outside the grid
                    const cameFromOverlay =
                        relatedTarget !== null &&
                        (relatedTarget.closest('.cdk-overlay-container') !== null ||
                            relatedTarget.closest('.lib-cell-edit-panel') !== null);

                    if (
                        (cameFromMenu || cameFromOverlay) &&
                        containingCell &&
                        hostElement.contains(containingCell)
                    ) {
                        // Focus returned from a menu or overlay panel - focus the cell's interactive widget
                        // (button, checkbox) for accessibility, or the cell if no widget exists.
                        containingCell.setAttribute('tabindex', '0');
                        this.focusCellOrWidget(containingCell);
                        // Update tracking for the focused cell
                        const row = containingCell.closest('tr') as HTMLElement | null;
                        if (row && containingCell.tagName === 'TD') {
                            this.updateLastFocusedDataCell(containingCell, row);
                        }
                        return;
                    }

                    // For all other cases where focus enters from outside (Tab/Shift+Tab),
                    // use handleGridTableFocusin which has scroll restoration logic and
                    // proper roving tabindex handling.
                    if (cameFromOutside) {
                        const bodyTable =
                            hostElement.querySelector('table.body-table') ??
                            hostElement.querySelector('table[role="grid"]');
                        if (bodyTable) {
                            this.handleGridTableFocusin(bodyTable as HTMLElement, event);
                        }
                        return;
                    }

                    // Focus moved within the grid to an interactive element - allow it
                }
            },
            { capture: true },
        );
        hostElement.addEventListener(
            'focus',
            (event: FocusEvent) => {
                if (this.isNavigating) event.stopPropagation();
            },
            { capture: true },
        );

        // KEYDOWN: Bypass Angular Aria Grid for navigation and selection keys.
        const navKeys = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End']);

        hostElement.addEventListener(
            'keydown',
            (event: KeyboardEvent) => {
                // Don't intercept keys when a menu/popup is open
                // Check both event target and activeElement (they may differ)
                const target = event.target as HTMLElement;
                const activeEl = document.activeElement as HTMLElement;

                // Any popup kind — menu, dialog, listbox, tree — not only menus.
                const isMenuOpen = (el: HTMLElement | null) =>
                    el !== null &&
                    el.getAttribute('aria-expanded') === 'true' &&
                    LibGridTableComponent.isPopupTrigger(el);

                if (isMenuOpen(target) || isMenuOpen(activeEl)) {
                    return; // Let Angular Aria Menu handle the key
                }

                // Don't intercept navigation keys when focus is in a text input/textarea
                // This allows editable cells to handle their own input navigation
                // Exclude checkbox inputs - they should participate in grid navigation
                const isTextInputFocused =
                    (activeEl.tagName === 'INPUT' &&
                        activeEl.getAttribute('type') !== 'checkbox') ||
                    activeEl.tagName === 'TEXTAREA' ||
                    activeEl.getAttribute('contenteditable') === 'true';

                // Handle Tab - exit grid to next/previous tabbable element
                if (event.key === 'Tab') {
                    // Skip Tab handling for text inputs - they handle their own Tab/panel behavior
                    if (isTextInputFocused) {
                        return;
                    }
                    this.handleTabNavigation(event);
                    return;
                }

                // Handle navigation keys - skip if text input is focused
                if (navKeys.has(event.key)) {
                    if (isTextInputFocused) {
                        return; // Let the text input handle arrow keys
                    }
                    event.stopPropagation();
                    // Moving to another cell leaves the open editor behind: close it.
                    this.cellEditors.dismissIf(origin => hostElement.contains(origin));
                    this.isNavigating = true;
                    this.performFastNavigation(event);
                    this.isNavigating = false;
                    return;
                }

                // Handle Enter/Space - delegate to interactive elements within cells
                if (event.key === 'Enter' || event.key === ' ') {
                    this.handleCellActivation(event);
                }
            },
            { capture: true },
        );
    }

    /**
     * The key of the row an element inside this grid's body belongs to, or
     * undefined when the element is not in one of this grid's rows.
     */
    private rowKeyForCellElement(element: HTMLElement): string | number | undefined {
        const host = this.elementRef.nativeElement as HTMLElement;
        if (!host.contains(element)) return undefined;
        const rowElement = element.closest('tr[data-row-index]') as HTMLElement | null;
        const row = rowElement ? this.rowDataFromElement(rowElement) : undefined;
        return row === undefined ? undefined : this.rowKey()(row);
    }

    /** The row backing a `<tr data-row-index>`, or undefined if it no longer exists. */
    private rowDataFromElement(rowElement: HTMLElement): T | undefined {
        const indexAttr = rowElement.getAttribute('data-row-index');
        if (indexAttr === null) return undefined;
        const index = parseInt(indexAttr, 10);
        const data = this.dataSource();
        if (index < 0 || index >= data.length) return undefined;
        return data[index];
    }

    /**
     * Resolve a pointer event against the two-stage selection model.
     *
     * Returns null when two-stage does not apply to this event at all — wrong
     * mode, the row checkbox (which always owns its own toggle), a
     * non-selectable full-width row, or no row under the pointer. Otherwise
     * `claimed` says whether selection consumes the interaction.
     */
    private resolveTwoStageTarget(event: MouseEvent): {
        claimed: boolean;
        key: string | number;
        row: T;
        rowElement: HTMLElement;
        cell: HTMLElement | null;
    } | null {
        if (this.rowActivation() !== 'two-stage') return null;

        const target = event.target as HTMLElement | null;
        if (!target) return null;

        // The checkbox toggles just its own row, selected or not, at any stage.
        if (target.closest('lib-checkbox')) return null;

        const rowElement = target.closest('tr[data-row-index]') as HTMLElement | null;
        if (!rowElement) return null;

        const row = this.rowDataFromElement(rowElement);
        if (row === undefined) return null;
        // Grouping / recurring-header rows keep their own click handlers.
        if (!this.checkIsRowSelectable(row)) return null;

        const key = this.rowKey()(row);
        return {
            claimed: this.selectionService.claimsInteraction(key, event),
            key,
            row,
            rowElement,
            cell: target.closest('td') as HTMLElement | null,
        };
    }

    /** The `selectionChange` action a modified click represents. */
    private clickAction(event: {
        shiftKey: boolean;
        ctrlKey: boolean;
        metaKey: boolean;
    }): GridTableSelectionChange<T>['action'] {
        if (event.shiftKey) return 'range';
        if (event.ctrlKey || event.metaKey) return 'toggle';
        return 'select';
    }

    /** Move the grid's single tab stop onto a cell and focus it. */
    private moveRovingFocusTo(cell: HTMLElement | null, rowElement: HTMLElement | null): void {
        if (!cell) return;
        const hostEl = this.elementRef.nativeElement as HTMLElement;
        hostEl.querySelectorAll('td[tabindex="0"], th[tabindex="0"]').forEach((el: Element) => {
            if (el !== cell) el.setAttribute('tabindex', '-1');
        });
        cell.setAttribute('tabindex', '0');
        cell.focus({ preventScroll: true });
        this.updateLastFocusedDataCell(cell, rowElement);
    }

    /**
     * Focusable descendants of a cell. Cells and headers are excluded at the
     * call site — the grid's own roving tabindex owns those.
     */
    private static readonly CELL_WIDGET_SELECTOR =
        'a[href], button, input, select, textarea, [tabindex], [contenteditable="true"]';

    /**
     * Popup triggers of every kind: `aria-haspopup` is `true`, `menu`,
     * `listbox`, `tree`, `grid` or `dialog`. Only "false" (or no attribute)
     * means no popup.
     */
    private static readonly POPUP_TRIGGER_SELECTOR =
        '[ngmenutrigger], [aria-haspopup]:not([aria-haspopup="false"])';

    private static isPopupTrigger(el: Element): boolean {
        return el.matches(LibGridTableComponent.POPUP_TRIGGER_SELECTOR);
    }

    /** Attribute holding a widget's original tabindex while it is parked. */
    private static readonly PARKED_TABINDEX_ATTR = 'data-lib-grid-parked-tabindex';

    /**
     * Two-stage's keyboard half: a row's interactive controls are tab stops
     * only while the row is selected. Without this, Tab walks every control in
     * every rendered row, which is the tab order a screen-reader user actually
     * has to sit through — the pointer path alone never shows it.
     *
     * Runs after render against the rows the virtual scroller has materialized.
     */
    private syncRowTabbability(): void {
        if (this.rowActivation() !== 'two-stage') return;

        const hostEl = this.elementRef.nativeElement as HTMLElement;
        // `data-row-key` is a string attribute; row keys may be numbers.
        const selected = new Set<string>();
        for (const key of this.selectionService.selectedKeys()) selected.add(String(key));

        const parkedAttr = LibGridTableComponent.PARKED_TABINDEX_ATTR;
        const rows = hostEl.querySelectorAll<HTMLElement>('tbody tr[data-row-key]');

        rows.forEach(rowElement => {
            const key = rowElement.getAttribute('data-row-key');
            const active = key !== null && selected.has(key);

            rowElement
                .querySelectorAll<HTMLElement>(LibGridTableComponent.CELL_WIDGET_SELECTOR)
                .forEach(el => {
                    // The cells themselves carry the roving tab stop.
                    if (el.tagName === 'TD' || el.tagName === 'TH') return;

                    if (active) {
                        const original = el.getAttribute(parkedAttr);
                        if (original === null) return;
                        el.removeAttribute(parkedAttr);
                        if (original === '') el.removeAttribute('tabindex');
                        else el.setAttribute('tabindex', original);
                        return;
                    }

                    if (el.hasAttribute(parkedAttr)) return;
                    // Already out of the tab order by the template's own doing
                    // (the row checkbox) — leave it exactly as it is.
                    if (el.getAttribute('tabindex') === '-1') return;
                    el.setAttribute(parkedAttr, el.getAttribute('tabindex') ?? '');
                    el.setAttribute('tabindex', '-1');
                });
        });
    }

    /**
     * Handle focus entering the grid table element (the body table with role="grid").
     * Determines focus direction and moves to appropriate cell.
     *
     * - Tab from outside grid (before) → first header cell
     * - Shift+Tab from outside grid (after) → last focused data cell (roving index)
     * - Focus from header (after Tab from header) → first data cell
     */
    private handleGridTableFocusin(tableElement: HTMLElement, event: FocusEvent): void {
        const hostEl = this.elementRef.nativeElement;
        const relatedTarget = event.relatedTarget as HTMLElement | null;

        const headerTable = hostEl.querySelector('table.header-table') as HTMLTableElement | null;
        const thead = headerTable?.querySelector('thead');
        const headerRow = thead?.querySelector('tr') as HTMLElement | null;
        const headerCells = headerRow
            ? (Array.from(headerRow.querySelectorAll('th[tabindex]')) as HTMLElement[])
            : [];

        // Check if focus came from inside the grid (header or data)
        const cameFromHeader = relatedTarget && thead?.contains(relatedTarget);
        const cameFromInsideGrid = relatedTarget && hostEl.contains(relatedTarget);

        let targetCell: HTMLElement | null = null;

        // Get tbody from the viewport
        let tbody = tableElement.querySelector('tbody') as HTMLTableSectionElement | null;
        if (!tbody) {
            const viewport = hostEl.querySelector('cdk-virtual-scroll-viewport');
            tbody = viewport?.querySelector('tbody') as HTMLTableSectionElement | null;
        }

        if (cameFromHeader) {
            // Tab from header cell → go to data roving index
            targetCell = this.getDataCellToFocus(tbody);
        } else if (cameFromInsideGrid) {
            // Focus came from inside grid (data area) - use roving index
            targetCell = this.getDataCellToFocus(tbody);
        } else {
            // Focus came from outside the grid - determine direction based on DOM position
            let focusFromBefore = true;
            if (relatedTarget) {
                const position = hostEl.compareDocumentPosition(relatedTarget);
                // DOCUMENT_POSITION_PRECEDING means relatedTarget is before hostEl in DOM order.
                // If relatedTarget is before hostEl, user pressed Tab (moving forward into grid).
                // If relatedTarget is after hostEl (FOLLOWING), user pressed Shift+Tab (moving backward into grid).
                focusFromBefore = (position & Node.DOCUMENT_POSITION_PRECEDING) !== 0;
            }

            if (focusFromBefore && headerCells.length > 0) {
                // Tab from before grid → focus first header cell
                targetCell = headerCells[0];
            } else {
                // Shift+Tab from after grid → focus data roving index
                targetCell = this.getDataCellToFocus(tbody);
            }
        }

        if (targetCell) {
            // Clear any existing tabindex="0" in the grid (except tables themselves)
            hostEl.querySelectorAll('td[tabindex="0"], th[tabindex="0"]').forEach((el: Element) => {
                if (el !== targetCell) {
                    el.setAttribute('tabindex', '-1');
                }
            });

            targetCell.setAttribute('tabindex', '0');

            // For shift+tab from outside to data cell, prevent jarring scroll
            const isDataCell = targetCell.tagName === 'TD';
            const cameFromOutsideGrid = !cameFromHeader && !cameFromInsideGrid;

            if (isDataCell && cameFromOutsideGrid) {
                // When focus enters from outside to a data cell in virtual scroll mode,
                // we need to restore the scroll position to prevent jarring scroll jumps.
                // The browser may have scrolled the viewport when focus entered.
                const viewport = hostEl.querySelector('cdk-virtual-scroll-viewport');
                if (viewport) {
                    // Use saved scroll position from when focus left, or current if not available
                    const scrollTopToRestore = this.savedViewportScrollTop ?? viewport.scrollTop;

                    // Check if target row should be visible at the saved scroll position,
                    // in the px rows are laid out at (rowHeight scaled to the root font).
                    const rowH =
                        this.virtualScrollDirective()?.getDefaultRowHeight() ?? this.rowHeight();
                    const viewportHeight = viewport.clientHeight;
                    const firstVisibleRow = Math.floor(scrollTopToRestore / rowH);
                    const lastVisibleRow = Math.ceil((scrollTopToRestore + viewportHeight) / rowH);
                    const rowShouldBeVisible =
                        this.lastFocusedDataRowIndex >= firstVisibleRow &&
                        this.lastFocusedDataRowIndex <= lastVisibleRow;

                    if (rowShouldBeVisible) {
                        // Row should be visible - restore scroll position and focus without additional scroll
                        viewport.scrollTop = scrollTopToRestore;
                        this.focusCellOrWidget(targetCell, { preventScroll: true });
                    } else {
                        // Row not visible at saved position - allow natural scroll to show it
                        this.focusCellOrWidget(targetCell);
                    }

                    // Clear saved scroll position after use
                    this.savedViewportScrollTop = null;
                } else {
                    this.focusCellOrWidget(targetCell);
                }
            } else if (isDataCell) {
                // Data cell from inside grid - use widget focus
                this.focusCellOrWidget(targetCell);
            } else {
                // Header cell - its single widget (a popup button, the
                // select-all checkbox) when it has one, as arrow keys do
                this.focusCellOrWidget(targetCell);
            }
        }
    }

    /** Track the last focused data cell position for restoring focus when tabbing back */
    private lastFocusedDataCell: HTMLElement | null = null;
    private lastFocusedDataRowIndex = -1;
    private lastFocusedDataColIndex = 0;

    /** Track the last focused header cell for restoring focus */
    private lastFocusedHeaderCell: HTMLElement | null = null;

    /** Track viewport scroll position when focus leaves the grid */
    private savedViewportScrollTop: number | null = null;

    /**
     * Update the last focused data cell tracking.
     * Called during arrow key navigation, Tab handling, and menu close events.
     * This enables restoring focus to the correct cell when tabbing back into the grid
     * or when virtual scroll has recycled the previously focused DOM element.
     */
    private updateLastFocusedDataCell(cell: HTMLElement, row: HTMLElement | null): void {
        this.lastFocusedDataCell = cell;
        if (row) {
            const rowIndexAttr = row.getAttribute('data-row-index');
            this.lastFocusedDataRowIndex = rowIndexAttr !== null ? parseInt(rowIndexAttr, 10) : -1;
            // Find cell's column index within the row
            const cells = Array.from(row.querySelectorAll('td[tabindex]')) as HTMLElement[];
            this.lastFocusedDataColIndex = cells.indexOf(cell);
            if (this.lastFocusedDataColIndex === -1) {
                // Cell might not have tabindex yet, try without the attribute selector
                const allCells = Array.from(row.querySelectorAll('td')) as HTMLElement[];
                this.lastFocusedDataColIndex = allCells.indexOf(cell);
            }
        }
    }

    /**
     * Handle Tab key navigation within and out of the grid.
     *
     * Tab order: [before grid] → Header (one tab stop) → Data (one tab stop) → [after grid]
     *
     * Header and data are each a SINGLE tab stop. Use arrow keys to navigate within each area.
     *
     * Tab behavior:
     * - From header → data area (roving index)
     * - From data → exit grid forward
     *
     * Shift+Tab behavior:
     * - From data → header (last focused header cell)
     * - From header → exit grid backward
     */
    private handleTabNavigation(event: KeyboardEvent): void {
        const hostEl = this.elementRef.nativeElement;
        const target = event.target as HTMLElement;
        const currentCell = target.closest('td, th') as HTMLElement | null;

        // Get header and body tables (separate tables in virtual scroll layout)
        const headerTable = hostEl.querySelector('table.header-table') as HTMLTableElement | null;
        const bodyTable = hostEl.querySelector('table.body-table') as HTMLTableElement | null;
        const thead = headerTable?.querySelector('thead') ?? null;
        const tbody = bodyTable?.querySelector('tbody') ?? null;
        const headerRow = thead?.querySelector('tr') as HTMLElement | null;
        const headerCells = headerRow
            ? (Array.from(headerRow.querySelectorAll('th[tabindex]')) as HTMLElement[])
            : [];

        // Detect if current focus is in header area
        const isInHeader =
            currentCell?.closest('thead') !== null ||
            (currentCell.tagName === 'TH' && headerCells.includes(currentCell));

        // Track last focused cells for restoring focus when tabbing back
        if (isInHeader && currentCell) {
            this.lastFocusedHeaderCell = currentCell;
        } else if (currentCell) {
            const row = currentCell.closest('tr') as HTMLElement | null;
            this.updateLastFocusedDataCell(currentCell, row);
        }

        // FROM DATA AREA
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- currentCell can be null
        if (!isInHeader && currentCell) {
            if (!event.shiftKey) {
                // Tab from data → exit grid forward (to element after grid)
                this.exitGridToNextTabbable(event, true);
                return;
            } else {
                // Shift+Tab from data → go to header (since header is before data)
                if (headerCells.length > 0) {
                    event.preventDefault();
                    event.stopPropagation();
                    const targetHeaderCell = this.getHeaderCellToFocus(headerCells);
                    if (targetHeaderCell) {
                        currentCell.setAttribute('tabindex', '-1');
                        targetHeaderCell.setAttribute('tabindex', '0');
                        this.focusCellOrWidget(targetHeaderCell);
                    }
                    return;
                }
                // No header cells → exit grid backward
                this.exitGridToNextTabbable(event, false);
                return;
            }
        }

        // FROM HEADER
        if (isInHeader && currentCell) {
            if (!event.shiftKey) {
                // Tab from header → go to data roving index cell
                event.preventDefault();
                event.stopPropagation();

                let targetDataCell = this.getDataCellToFocus(tbody);

                // Fallback: search in viewport if tbody query failed
                if (!targetDataCell) {
                    const viewport = hostEl.querySelector('cdk-virtual-scroll-viewport');
                    if (viewport) {
                        targetDataCell = viewport.querySelector(
                            'td[tabindex]',
                        ) as HTMLElement | null;
                    }
                }

                if (targetDataCell) {
                    currentCell.setAttribute('tabindex', '-1');
                    targetDataCell.setAttribute('tabindex', '0');
                    this.focusCellOrWidget(targetDataCell);
                } else {
                    // No data cells, exit grid forward
                    this.exitGridToNextTabbable(event, true);
                }
                return;
            } else {
                // Shift+Tab from header → exit grid backward (to element before grid)
                this.exitGridToNextTabbable(event, false);
                return;
            }
        }

        // Fallback: exit grid in appropriate direction
        this.exitGridToNextTabbable(event, !event.shiftKey);
    }

    /**
     * Get the first data cell in the grid.
     */
    private getFirstDataCell(tbody: HTMLTableSectionElement | null): HTMLElement | null {
        if (tbody) {
            const firstRow = tbody.querySelector('tr');
            if (firstRow) {
                return firstRow.querySelector('td[tabindex]') as HTMLElement | null;
            }
        }
        return null;
    }

    /**
     * Get the header cell to focus when entering the header area.
     * Returns the last focused header cell if still valid, otherwise first cell.
     */
    private getHeaderCellToFocus(headerCells: HTMLElement[]): HTMLElement | null {
        if (this.lastFocusedHeaderCell && headerCells.includes(this.lastFocusedHeaderCell)) {
            return this.lastFocusedHeaderCell;
        }
        return headerCells[0] ?? null;
    }

    /**
     * Get the data cell to focus when entering the data area.
     * Uses stored row/column indices to find the cell in virtual scroll scenarios
     * where DOM elements may have been recycled.
     */
    private getDataCellToFocus(tbody: HTMLTableSectionElement | null): HTMLElement | null {
        // Try to use last focused cell if it's still in the DOM
        if (this.lastFocusedDataCell && document.contains(this.lastFocusedDataCell)) {
            // Verify the cell's row still has the correct data-row-index (not recycled)
            // In virtual scroll, the same DOM element may be reused for different data rows
            const row = this.lastFocusedDataCell.closest('tr');
            const rowIndex = row?.getAttribute('data-row-index');
            if (rowIndex != null && parseInt(rowIndex, 10) === this.lastFocusedDataRowIndex) {
                return this.lastFocusedDataCell;
            }
        }

        // DOM element was recycled or removed - find by stored row/col indices
        if (this.lastFocusedDataRowIndex >= 0 && tbody) {
            const targetRow = tbody.querySelector(
                `tr[data-row-index="${this.lastFocusedDataRowIndex}"]`,
            ) as HTMLElement | null;
            if (targetRow) {
                const cells = Array.from(
                    targetRow.querySelectorAll('td[tabindex]'),
                ) as HTMLElement[];
                const targetCell = (cells[
                    Math.min(this.lastFocusedDataColIndex, cells.length - 1)
                ] ?? cells[0]) as HTMLElement | undefined;
                if (targetCell) {
                    // Update the stored reference for future lookups
                    this.lastFocusedDataCell = targetCell;
                    return targetCell;
                }
            }
            // Row not currently in viewport - fall through to first visible cell
        }

        // Fallback to first visible data cell (don't try to scroll to off-screen cell)
        if (tbody) {
            const firstRow = tbody.querySelector('tr');
            if (firstRow) {
                return firstRow.querySelector('td[tabindex]') as HTMLElement | null;
            }
        }
        return null;
    }

    /**
     * Focus the interactive widget inside a cell if present, otherwise focus the cell itself.
     * This improves accessibility by allowing screen readers to announce the widget
     * (e.g., "checkbox, not checked" instead of just "gridcell").
     */
    private focusCellOrWidget(cell: HTMLElement, options?: FocusOptions): void {
        // Check for interactive elements that should receive focus directly
        // Priority: checkbox input > button/menu trigger > cell itself
        const checkbox = cell.querySelector(
            'lib-checkbox input[type="checkbox"], input[type="checkbox"]',
        ) as HTMLElement | null;
        if (checkbox) {
            checkbox.focus(options);
            return;
        }

        const button = cell.querySelector(
            `button[tabindex="-1"], ${LibGridTableComponent.POPUP_TRIGGER_SELECTOR}`,
        ) as HTMLElement | null;
        if (button) {
            button.focus(options);
            return;
        }

        // No focusable widget found, focus the cell itself
        cell.focus(options);
    }

    /**
     * Exit the grid and focus the next/previous tabbable element outside.
     */
    private exitGridToNextTabbable(event: KeyboardEvent, forward: boolean): void {
        const hostEl = this.elementRef.nativeElement;

        // Get all focusable elements in the document
        const focusableSelector = [
            'a[href]:not([disabled])',
            'button:not([disabled])',
            'input:not([disabled]):not([type="hidden"])',
            'select:not([disabled])',
            'textarea:not([disabled])',
            '[tabindex]:not([tabindex="-1"]):not([disabled])',
        ].join(', ');

        const allFocusable = Array.from(document.querySelectorAll(focusableSelector)).filter(el => {
            // Must be visible
            const style = window.getComputedStyle(el as HTMLElement);
            if (style.display === 'none' || style.visibility === 'hidden') return false;
            // Must have dimensions
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
        }) as HTMLElement[];

        if (allFocusable.length === 0) return;

        // Find elements inside the grid
        const gridElements = new Set(allFocusable.filter(el => hostEl.contains(el)));

        // Find elements outside the grid
        const outsideElements = allFocusable.filter(el => !hostEl.contains(el));
        if (outsideElements.length === 0) return;

        // Find the grid's position in document order
        const firstGridElement = allFocusable.find(el => hostEl.contains(el));
        const lastGridElement = [...allFocusable].reverse().find(el => hostEl.contains(el));

        const firstGridIndex = firstGridElement ? allFocusable.indexOf(firstGridElement) : -1;
        const lastGridIndex = lastGridElement ? allFocusable.indexOf(lastGridElement) : -1;

        let targetElement: HTMLElement | null = null;

        if (forward) {
            // Find first element after the grid
            for (let i = lastGridIndex + 1; i < allFocusable.length; i++) {
                if (!gridElements.has(allFocusable[i])) {
                    targetElement = allFocusable[i];
                    break;
                }
            }
            // Wrap around if needed
            if (!targetElement) {
                for (let i = 0; i < firstGridIndex; i++) {
                    if (!gridElements.has(allFocusable[i])) {
                        targetElement = allFocusable[i];
                        break;
                    }
                }
            }
        } else {
            // Find last element before the grid
            for (let i = firstGridIndex - 1; i >= 0; i--) {
                if (!gridElements.has(allFocusable[i])) {
                    targetElement = allFocusable[i];
                    break;
                }
            }
            // Wrap around if needed
            if (!targetElement) {
                for (let i = allFocusable.length - 1; i > lastGridIndex; i--) {
                    if (!gridElements.has(allFocusable[i])) {
                        targetElement = allFocusable[i];
                        break;
                    }
                }
            }
        }

        if (targetElement) {
            event.preventDefault();
            event.stopPropagation();

            // Save viewport scroll position before focus leaves the grid.
            // This allows us to restore it when focus returns via Shift+Tab,
            // preventing jarring scroll jumps.
            const viewport = hostEl.querySelector('cdk-virtual-scroll-viewport');
            if (viewport) {
                this.savedViewportScrollTop = viewport.scrollTop;
            }

            targetElement.focus();
        }
    }

    /**
     * Handle Enter/Space key on cells.
     * Delegates to interactive elements or triggers row selection.
     */
    private handleCellActivation(event: KeyboardEvent): void {
        const target = event.target as HTMLElement;
        const cell = target.closest('td, th') as HTMLElement | null;
        if (!cell) return;

        // Two-stage keyboard parity: Enter/Space on an unselected row selects
        // it and stops there, exactly as the first click does. The cell's own
        // control is not reachable yet anyway — syncRowTabbability() parked it.
        if (this.rowActivation() === 'two-stage' && !target.closest('lib-checkbox')) {
            const rowElement = cell.closest('tr[data-row-index]') as HTMLElement | null;
            const rowData = rowElement ? this.rowDataFromElement(rowElement) : undefined;
            if (
                rowElement &&
                rowData !== undefined &&
                this.checkIsRowSelectable(rowData) &&
                !this.selectionService.isSelected(this.rowKey()(rowData))
            ) {
                event.stopPropagation();
                event.preventDefault();
                this.selectRowByElement(rowElement, event);
                return;
            }
        }

        // Check for full-width cell with interactive content (role="button" or similar)
        // Full-width cells often contain expandable headers or other interactive elements
        const isFullWidthCell = cell.classList.contains('full-width-cell');
        if (isFullWidthCell) {
            // Look for role="button" element (common for expand/collapse headers)
            const roleButton = cell.querySelector('[role="button"]') as HTMLElement | null;
            if (roleButton) {
                event.stopPropagation();
                event.preventDefault();
                // Dispatch a synthetic keyboard event to trigger the element's handlers
                roleButton.click();
                return;
            }
        }

        // Find interactive element within the cell
        const checkbox = cell.querySelector(
            'lib-checkbox input[type="checkbox"]',
        ) as HTMLInputElement | null;
        const menuTrigger = cell.querySelector(
            LibGridTableComponent.POPUP_TRIGGER_SELECTOR,
        ) as HTMLElement | null;
        const button = cell.querySelector('button:not([ngmenutrigger])') as HTMLElement | null;
        const link = cell.querySelector('a') as HTMLElement | null;

        // Space on checkbox - toggle it
        if (event.key === ' ' && checkbox) {
            event.stopPropagation();
            event.preventDefault();
            checkbox.click();
            return;
        }

        // Enter/Space on menu trigger - focus it first, then click to open
        // lib-menu uses cdkTrapFocus to auto-focus the first menu item when opened
        if (menuTrigger) {
            event.stopPropagation();
            event.preventDefault();
            menuTrigger.focus();
            menuTrigger.click();
            return;
        }

        // Enter/Space in a lib-grid-table-header: activate the header button
        // that has focus (sort or filter), or the sort button when the th
        // itself has it. Space included: a button only clicks on Space's
        // keyup, and preventDefault here keeps that from clicking twice.
        if (cell.tagName === 'TH') {
            const header = cell.querySelector<HTMLElement>('lib-grid-table-header');
            const headerButton =
                header && target !== cell && target.tagName === 'BUTTON' && header.contains(target)
                    ? target
                    : header?.querySelector<HTMLElement>('.header-sort-button');
            if (headerButton) {
                event.stopPropagation();
                event.preventDefault();
                headerButton.click();
                return;
            }
        }

        // Enter on button - click it
        if (event.key === 'Enter' && button) {
            event.stopPropagation();
            event.preventDefault();
            button.click();
            return;
        }

        // Enter on link - follow it
        if (event.key === 'Enter' && link) {
            event.stopPropagation();
            event.preventDefault();
            link.click();
            return;
        }

        // No interactive element found - select the row
        // (but only if not on header)
        const row = cell.closest('tr[data-row-index]') as HTMLElement | null;
        if (row) {
            event.stopPropagation();
            event.preventDefault();
            this.selectRowByElement(row, event);
        }
    }

    /** Make a header cell the header's roving tab stop (focus is already on or in it). */
    private takeHeaderTabStop(headerCell: HTMLElement): void {
        const hostEl = this.elementRef.nativeElement as HTMLElement;
        hostEl.querySelectorAll('thead th[tabindex="0"]').forEach((el: Element) => {
            if (el !== headerCell) el.setAttribute('tabindex', '-1');
        });
        headerCell.setAttribute('tabindex', '0');
        this.lastFocusedHeaderCell = headerCell;
    }

    /**
     * Handle row selection during keyboard navigation.
     * Extracted to reuse in both sync and async (scroll) navigation paths.
     */
    private handleRowSelectionForNavigation(
        nextRow: HTMLElement,
        event: KeyboardEvent,
        getDataIndex: (row: HTMLElement) => number,
    ): void {
        const dataIndex = getDataIndex(nextRow);
        if (dataIndex >= 0 && this.selectionMode() !== 'none') {
            const data = this.dataSource();
            if (dataIndex < data.length) {
                const rowData = data[dataIndex];

                // Skip selection for non-selectable rows
                if (!this.checkIsRowSelectable(rowData)) {
                    return;
                }

                const key = this.rowKey()(rowData);

                if (event.ctrlKey || event.metaKey) {
                    this.selectionService.setFocus(key, this.desiredColumnIndex);
                } else if (event.shiftKey && this.selectionMode() === 'multi') {
                    this.selectionService.selectRange(key);
                    this.selectionService.setFocus(key, this.desiredColumnIndex);
                    this.emitSelectionChange('range', rowData);
                } else {
                    this.selectionService.handleClick(key, {
                        shiftKey: false,
                        ctrlKey: false,
                        metaKey: false,
                    });
                    this.emitSelectionChange('select', rowData);
                }
            }
        }
    }

    /**
     * Select a row by its DOM element.
     */
    private selectRowByElement(row: HTMLElement, event: KeyboardEvent): void {
        const rowIndex = row.getAttribute('data-row-index');
        if (rowIndex === null) return;

        const idx = parseInt(rowIndex, 10);
        const data = this.dataSource();
        if (idx < 0 || idx >= data.length) return;

        const rowData = data[idx];

        // Skip selection for non-selectable rows
        if (!this.checkIsRowSelectable(rowData)) {
            return;
        }

        const key = this.rowKey()(rowData);

        // Handle selection with modifier keys
        this.selectionService.handleClick(key, {
            shiftKey: event.shiftKey,
            ctrlKey: event.ctrlKey,
            metaKey: event.metaKey,
        });

        this.emitSelectionChange(this.clickAction(event), rowData);
    }

    /**
     * Pure DOM-based keyboard navigation with selection support.
     *
     * Behavior:
     * - Arrow keys: Move focus and select the new row
     * - Shift+Arrow: Extend range selection from anchor to new row
     * - Ctrl/Cmd+Arrow: Move focus without changing selection
     * - Maintains column index when navigating through full-width rows
     * - Focus stays on the cell, not inner interactive elements
     *
     * IMPORTANT: In virtual scroll mode, DOM row indices don't match data indices.
     * We must use data-row-index attribute to get the actual data index.
     */
    private performFastNavigation(event: KeyboardEvent): void {
        const target = event.target as HTMLElement;
        const currentCell = target.closest('td, th') as HTMLElement | null;
        if (!currentCell) return;

        const currentRow = currentCell.closest('tr') as HTMLElement | null;
        if (!currentRow) return;

        const hostEl = this.elementRef.nativeElement;

        // Get header and body tables (separate tables in virtual scroll layout)
        const headerTable = hostEl.querySelector('table.header-table') as HTMLTableElement | null;
        const bodyTable = hostEl.querySelector('table.body-table') as HTMLTableElement | null;

        const tbody = bodyTable?.querySelector('tbody');
        const thead = headerTable?.querySelector('thead');

        // Get all visible data rows from the body table
        const allRows = tbody ? (Array.from(tbody.querySelectorAll('tr')) as HTMLElement[]) : [];
        const headerRow = thead?.querySelector('tr') as HTMLElement | null;

        // DOM index is the position in visible rows (for DOM navigation)
        const currentDomIndex = allRows.indexOf(currentRow);
        const isInHeader = currentRow.closest('thead') !== null;

        // Helper to get data index from DOM row (uses data-row-index attribute)
        const getDataIndex = (row: HTMLElement): number => {
            const attr = row.getAttribute('data-row-index');
            return attr !== null ? parseInt(attr, 10) : -1;
        };

        const getCells = (row: HTMLElement) =>
            Array.from(row.querySelectorAll('td, th')) as HTMLElement[];
        const currentCells = getCells(currentRow);
        const currentCellIndex = currentCells.indexOf(currentCell);

        // Update desired column index for horizontal navigation
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            this.desiredColumnIndex = currentCellIndex + (event.key === 'ArrowRight' ? 1 : -1);
        } else if (!isInHeader && currentCells.length > 1) {
            // For vertical navigation on regular rows, update desired column
            this.desiredColumnIndex = currentCellIndex;
        }

        // Track current cell as last focused for Tab recovery (before we navigate away)
        if (!isInHeader) {
            this.updateLastFocusedDataCell(currentCell, currentRow);
        }

        let nextCell: HTMLElement | null = null;
        let nextRow: HTMLElement | null = null;

        // Check if current cell is a full-width cell with an expandable element
        const isFullWidthCell = currentCell.classList.contains('full-width-cell');
        const _expandableElement = isFullWidthCell
            ? (currentCell.querySelector('[role="button"][aria-expanded]') as HTMLElement | null)
            : null;

        switch (event.key) {
            case 'ArrowRight':
                // On full-width row, just stay on the cell (no horizontal navigation)
                if (isFullWidthCell) {
                    // Do nothing - full-width rows only have one cell
                    nextCell = null;
                    nextRow = null;
                } else {
                    nextCell = currentCells[currentCellIndex + 1] ?? null;
                    nextRow = currentRow;
                }
                break;

            case 'ArrowLeft':
                // On full-width row, just stay on the cell (no horizontal navigation)
                if (isFullWidthCell) {
                    // Do nothing - full-width rows only have one cell
                    nextCell = null;
                    nextRow = null;
                } else {
                    nextCell = currentCells[currentCellIndex - 1] ?? null;
                    nextRow = currentRow;
                }
                break;

            case 'ArrowDown':
                if (isInHeader && allRows.length > 0) {
                    nextRow = allRows[0];
                } else if (currentDomIndex >= 0 && currentDomIndex < allRows.length - 1) {
                    nextRow = allRows[currentDomIndex + 1];
                } else if (currentDomIndex === allRows.length - 1) {
                    // At bottom of visible rows - scroll to show next row
                    const currentDataIndex = getDataIndex(currentRow);
                    const nextDataIndex = currentDataIndex + 1;
                    if (nextDataIndex < this.dataSource().length) {
                        this.viewport()?.scrollToIndex(nextDataIndex, 'smooth');
                        // After scroll, the row should appear - use requestAnimationFrame to wait
                        event.preventDefault();
                        requestAnimationFrame(() => {
                            const newRows = tbody
                                ? (Array.from(tbody.querySelectorAll('tr')) as HTMLElement[])
                                : [];
                            const targetRow = newRows.find(r => getDataIndex(r) === nextDataIndex);
                            if (targetRow) {
                                const cells = getCells(targetRow);
                                const targetCell =
                                    cells.length === 1
                                        ? cells[0]
                                        : cells[
                                              Math.min(this.desiredColumnIndex, cells.length - 1)
                                          ] ?? cells[0];
                                // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- cells can be empty
                                if (targetCell) {
                                    currentCell.setAttribute('tabindex', '-1');
                                    targetCell.setAttribute('tabindex', '0');
                                    this.focusCellOrWidget(targetCell);
                                    this.handleRowSelectionForNavigation(
                                        targetRow,
                                        event,
                                        getDataIndex,
                                    );
                                }
                            }
                        });
                        return; // Early return - handled async
                    }
                }
                if (nextRow) {
                    const cells = getCells(nextRow);
                    if (cells.length === 1) {
                        nextCell = cells[0];
                    } else {
                        nextCell =
                            cells[Math.min(this.desiredColumnIndex, cells.length - 1)] ?? cells[0];
                    }
                }
                break;

            case 'ArrowUp':
                if (currentDomIndex > 0) {
                    nextRow = allRows[currentDomIndex - 1];
                } else if (currentDomIndex === 0) {
                    // At top of visible rows - check if we need to scroll or go to header
                    const currentDataIndex = getDataIndex(currentRow);

                    if (currentDataIndex === 0 && headerRow) {
                        // At first data row - navigate to header
                        nextRow = headerRow;
                    } else if (currentDataIndex > 0) {
                        // Need to scroll up to show previous row
                        const prevDataIndex = currentDataIndex - 1;
                        this.viewport()?.scrollToIndex(prevDataIndex, 'smooth');
                        event.preventDefault();
                        requestAnimationFrame(() => {
                            const newRows = tbody
                                ? (Array.from(tbody.querySelectorAll('tr')) as HTMLElement[])
                                : [];
                            const targetRow = newRows.find(r => getDataIndex(r) === prevDataIndex);
                            if (targetRow) {
                                const cells = getCells(targetRow);
                                const targetCell =
                                    cells.length === 1
                                        ? cells[0]
                                        : cells[
                                              Math.min(this.desiredColumnIndex, cells.length - 1)
                                          ] ?? cells[0];
                                // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- cells can be empty
                                if (targetCell) {
                                    currentCell.setAttribute('tabindex', '-1');
                                    targetCell.setAttribute('tabindex', '0');
                                    this.focusCellOrWidget(targetCell);
                                    this.handleRowSelectionForNavigation(
                                        targetRow,
                                        event,
                                        getDataIndex,
                                    );
                                }
                            }
                        });
                        return; // Early return - handled async
                    }
                } else if (isInHeader) {
                    // Already in header, can't go up further
                    // Do nothing
                }
                if (nextRow) {
                    const cells = getCells(nextRow);
                    if (cells.length === 1) {
                        nextCell = cells[0];
                    } else {
                        nextCell =
                            cells[Math.min(this.desiredColumnIndex, cells.length - 1)] ?? cells[0];
                    }
                }
                break;

            case 'Home':
                if (event.ctrlKey && allRows.length > 0) {
                    nextRow = allRows[0];
                    nextCell = getCells(nextRow)[0] ?? null;
                    this.desiredColumnIndex = 0;
                } else {
                    nextCell = currentCells[0] ?? null;
                    nextRow = currentRow;
                    this.desiredColumnIndex = 0;
                }
                break;

            case 'End':
                if (event.ctrlKey && allRows.length > 0) {
                    nextRow = allRows[allRows.length - 1];
                    const cells = getCells(nextRow);
                    nextCell = cells[cells.length - 1] ?? null;
                    this.desiredColumnIndex = cells.length - 1;
                } else {
                    nextCell = currentCells[currentCells.length - 1] ?? null;
                    nextRow = currentRow;
                    this.desiredColumnIndex = currentCells.length - 1;
                }
                break;
        }

        if (nextCell && nextRow) {
            event.preventDefault();

            // Roving tabindex: move tab stop to new cell
            currentCell.setAttribute('tabindex', '-1');
            nextCell.setAttribute('tabindex', '0');

            // Focus the interactive element inside the cell if present, otherwise the cell itself
            this.focusCellOrWidget(nextCell);

            // Track the new cell as last focused (for Tab recovery)
            const nextRowIsData = nextRow.closest('tbody') !== null;
            if (nextRowIsData) {
                this.updateLastFocusedDataCell(nextCell, nextRow);
            }

            // Handle row selection for data rows (not header)
            this.handleRowSelectionForNavigation(nextRow, event, getDataIndex);
        }
    }

    /**
     * Pre-computed row states to avoid function calls in template.
     * Maps row key -> { selected, focused }
     */
    protected readonly rowStates = computed(() => {
        const states = new Map<string | number, { selected: boolean; focused: boolean }>();
        const selectedKeys = this.selectionService.selectedKeys();
        const focusedKey = this.selectionService.focusedRowKey();
        const keyFn = this.rowKey();

        for (const row of this.dataSource()) {
            const key = keyFn(row);
            states.set(key, {
                selected: selectedKeys.has(key),
                focused: focusedKey === key,
            });
        }
        return states;
    });

    /**
     * Cache for cell contexts to avoid creating new objects on every render.
     * Key format: `${rowKey}:${columnId}`
     */
    private cellContextCache = new Map<string, GridTableCellContext<T>>();
    private lastDataSourceRef: T[] | null = null;

    /** Current sort state */
    protected readonly sortState = signal<{ active: string; direction: ColumnSortDirection }>({
        active: '',
        direction: null,
    });

    /** Current edit state */
    protected readonly editState = signal<GridTableEditState>({
        rowKey: null,
        columnId: null,
        isActive: false,
    });

    /** Visible columns (filtered by hidden flag) */
    protected readonly visibleColumns = computed(() => this.columns().filter(col => !col.hidden));

    /** Total column count including checkbox and actions columns */
    protected readonly totalColumnCount = computed(() => {
        let count = this.visibleColumns().length;
        if (this.selectionMode() === 'multi') {
            count += 1; // Checkbox column
            if (this.bulkActions().length > 0) {
                count += 1; // Actions column
            }
        }
        return count;
    });

    /** Row count for ARIA */
    protected readonly rowCount = computed(() => this.dataSource().length + 1);

    /**
     * Header checkbox state. Tri-state over **the rows currently displayed**
     * and selectable — with the windowed transactions query that is the loaded
     * page, not the whole filtered set (see the selection service's class doc).
     * `allSelected` drives `checked`, `someSelected` drives `indeterminate`.
     */
    protected readonly allSelected = this.selectionService.allSelected;

    /** Whether some but not all selectable displayed rows are selected */
    protected readonly someSelected = this.selectionService.someSelected;

    /** CSS variable for grid columns */
    protected readonly gridColumnsStyle = computed(() => {
        const cols: string[] = [];

        // Fixed tracks follow the stylesheet's max(px, rem) boxes, so they
        // grow with the root font and hold their px at scale 1.
        if (this.selectionMode() === 'multi') {
            cols.push('max(48px, 3rem)'); // Checkbox column
        }

        for (const col of this.visibleColumns()) {
            cols.push(col.width ?? 'minmax(max(100px, 6.25rem), 1fr)');
        }

        if (this.selectionMode() === 'multi' && this.bulkActions().length > 0) {
            cols.push('max(48px, 3rem)'); // Actions column
        }

        return cols.join(' ');
    });

    private readonly translate = injectOptionalTranslate();
    /**
     * Bumped on every language change so template bindings that call
     * a11yLabel() re-evaluate under zoneless/OnPush change detection
     * (reading the signal registers the template dependency).
     */
    private readonly langTick = signal(0);

    /**
     * Translated ARIA label with an English fallback for apps that don't
     * configure ngx-translate (see injectOptionalTranslate).
     */
    protected a11yLabel(key: string, fallback: string, params?: Record<string, unknown>): string {
        this.langTick();
        return this.translate ? this.translate.instant(key, params) : fallback;
    }

    constructor() {
        this.translate?.onLangChange
            .pipe(takeUntilDestroyed())
            .subscribe(() => this.langTick.update(v => v + 1));

        // Sync selection service with inputs
        effect(() => {
            this.selectionService.configure(
                this.selectionMode(),
                this.rowKey(),
                this.dataSource(),
                this.isRowSelectable(),
            );
        });

        // Update data source in selection service when data changes
        effect(() => {
            this.selectionService.updateDataSource(this.dataSource());
        });

        // A cell editor belongs to its row. When the selection moves off that
        // row — a click, Shift/Ctrl+click, a keyboard selection, the model
        // changing from outside — the editor closes, discarding its edit.
        effect(() => {
            const selected = this.selectionService.selectedKeys();
            untracked(() =>
                this.cellEditors.dismissIf(origin => {
                    const key = this.rowKeyForCellElement(origin);
                    return key !== undefined && !selected.has(key);
                }),
            );
        });

        // Two-stage activation is a property of the selection model, so the
        // service — not the templates — is where the input lands.
        effect(() => {
            this.selectionService.activationMode.set(this.rowActivation());
        });

        // Sync selectedKeys model with selection service (bidirectional)
        // Use untracked to prevent circular dependencies between the two effects

        // Model → Service: Update selection service when model changes externally
        // This MUST run before Service → Model to properly initialize from parent binding
        effect(() => {
            const modelKeys = this.selectedKeys();
            const serviceKeys = untracked(() => this.selectionService.selectedKeys());
            this.modelSyncedIntoService = true;

            if (!this.setsAreEqual(modelKeys, serviceKeys)) {
                this.selectionService.selectedKeys.set(new Set(modelKeys));

                // When externally setting a single key, also update anchor for shift+click
                if (modelKeys.size === 1) {
                    const [key] = modelKeys;
                    this.selectionService.anchorKey.set(key);
                }
            }
        });

        // Service → Model: Update model when selection service changes.
        //
        // The guard here is ONLY about the init race: before the effect above
        // has run once, the service is empty while the parent's binding may
        // already hold keys, and copying that emptiness outward would wipe an
        // initial selection. It must not survive past that first sync — when it
        // did, `deselectAll()` was swallowed on the way back to the parent, so
        // the header checkbox selected every row and then could never clear
        // them. Select-all and deselect-all are symmetric, and this is where
        // that symmetry was being lost.
        effect(() => {
            const serviceKeys = this.selectionService.selectedKeys();
            const modelKeys = untracked(() => this.selectedKeys());

            if (!this.modelSyncedIntoService && serviceKeys.size === 0 && modelKeys.size > 0) {
                return;
            }

            if (!this.setsAreEqual(serviceKeys, modelKeys)) {
                this.selectedKeys.set(new Set(serviceKeys));
            }
        });

        // Emit rowFocus when focused row changes
        afterRenderEffect(() => {
            const focusedKey = this.selectionService.focusedRowKey();
            if (focusedKey !== null) {
                const row = this.dataSource().find(r => this.rowKey()(r) === focusedKey);
                if (row) {
                    this.rowFocus.emit(row);
                }
            }
        });

        // Set up event interceptors, scrollbar width CSS variable, and horizontal scroll sync
        // This runs once after the first render
        let interceptorSetup = false;
        afterRenderEffect(() => {
            if (!interceptorSetup) {
                this.setupEventInterceptors();
                this.setupScrollbarWidth();
                this.setupHorizontalScrollSync();
                this.setupRenderedRowTracking();
                interceptorSetup = true;
            }
        });

        // Keep the per-row tab order in step with selection and with whatever
        // rows the virtual scroller currently has materialized.
        afterRenderEffect(() => {
            this.renderedRowsTick();
            this.selectionService.selectedKeys();
            this.rowActivation();
            this.syncRowTabbability();
        });
    }

    /**
     * Bump {@link renderedRowsTick} whenever the virtual scroller materializes
     * or recycles a row, so the tab-order pass re-runs against the DOM that is
     * actually there.
     *
     * `renderedRangeStream` is not enough on its own: it is a plain Subject and
     * the viewport's first `setRenderedRange` happens while it attaches, before
     * anything here can subscribe — the first screenful of rows would arrive
     * unobserved. Recycling is the mirror problem: cdkVirtualFor reuses a view
     * and only rewrites its bindings, so no child list changes at all. Watching
     * both childList and `data-row-key` catches each case.
     */
    private setupRenderedRowTracking(): void {
        const hostEl = this.elementRef.nativeElement as HTMLElement;
        const tbody = hostEl.querySelector('tbody');
        if (!tbody) return;

        const observer = new MutationObserver(() =>
            this.renderedRowsTick.update(tick => tick + 1),
        );
        observer.observe(tbody, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['data-row-key'],
        });
        this.destroyRef.onDestroy(() => observer.disconnect());
    }

    /**
     * Calculate scrollbar width and set as CSS variable for header alignment.
     * This ensures the header table accounts for the body's scrollbar width.
     */
    private setupScrollbarWidth(): void {
        // Create a test element to measure the scrollbar width
        const outer = document.createElement('div');
        outer.style.visibility = 'hidden';
        outer.style.overflow = 'scroll';
        outer.style.width = '100px';
        outer.style.height = '100px';
        document.body.appendChild(outer);

        const inner = document.createElement('div');
        inner.style.width = '100%';
        inner.style.height = '100%';
        outer.appendChild(inner);

        const scrollbarWidth = outer.offsetWidth - inner.offsetWidth;
        document.body.removeChild(outer);

        // Set the CSS variable (fallback to 0 if overlay scrollbars)
        this.elementRef.nativeElement.style.setProperty('--scrollbar-width', `${scrollbarWidth}px`);
    }

    /**
     * Synchronize horizontal scroll between body viewport and header table.
     * When the body scrolls horizontally, the header wrapper mirrors the scrollLeft.
     */
    private setupHorizontalScrollSync(): void {
        const viewportRef = this.viewport();
        const wrapperRef = this.headerScrollWrapper();
        if (!viewportRef || !wrapperRef) return;

        const viewportEl = viewportRef.elementRef.nativeElement;
        const wrapperEl = wrapperRef.nativeElement;
        let rafId: number | null = null;

        const onScroll = () => {
            if (rafId !== null) return;
            rafId = requestAnimationFrame(() => {
                wrapperEl.scrollLeft = viewportEl.scrollLeft;
                rafId = null;
            });
        };

        viewportEl.addEventListener('scroll', onScroll, { passive: true });

        this.destroyRef.onDestroy(() => {
            viewportEl.removeEventListener('scroll', onScroll);
            if (rafId !== null) cancelAnimationFrame(rafId);
        });
    }

    // ==================== Template Helpers ====================

    /**
     * Track function for rows.
     */
    protected trackByRow = (_index: number, row: T): string | number => {
        return this.rowKey()(row);
    };

    /**
     * Track function for columns.
     */
    protected trackByColumn = (_index: number, col: GridTableColumnDef<T>): string => {
        return col.id;
    };

    /**
     * Get pre-computed row state (selected/focused) from cache.
     * Returns object with both values to minimize lookups.
     */
    protected getRowState(row: T): { selected: boolean; focused: boolean } {
        const key = this.rowKey()(row);
        return this.rowStates().get(key) ?? { selected: false, focused: false };
    }

    /**
     * Check if a row is selected.
     * @deprecated Use getRowState() for better performance
     */
    protected isRowSelected(row: T): boolean {
        return this.getRowState(row).selected;
    }

    /**
     * Check if a row has focus.
     * @deprecated Use getRowState() for better performance
     */
    protected isRowFocused(row: T): boolean {
        return this.getRowState(row).focused;
    }

    /**
     * Get the current sort direction for a column.
     */
    protected getSortDirection(columnId: string): ColumnSortDirection {
        const state = this.sortState();
        return state.active === columnId ? state.direction : null;
    }

    /**
     * `aria-sort` for a header cell: only on columns that sort by clicking the
     * header (a header action takes that click instead).
     */
    protected getAriaSort(
        column: GridTableColumnDef<T>,
    ): 'ascending' | 'descending' | 'none' | null {
        if (!column.sortable || column.headerAction) return null;
        const direction = this.getSortDirection(column.id);
        return direction === 'asc' ? 'ascending' : direction === 'desc' ? 'descending' : 'none';
    }

    /**
     * Check if a cell is being edited.
     */
    protected isEditing(row: T, column: GridTableColumnDef<T>): boolean {
        const state = this.editState();
        return (
            state.isActive && state.rowKey === this.rowKey()(row) && state.columnId === column.id
        );
    }

    /**
     * Get the value for a cell.
     */
    protected getCellValue(row: T, column: GridTableColumnDef<T>): unknown {
        if (column.valueAccessor) {
            return column.valueAccessor(row);
        }
        return (row as Record<string, unknown>)[column.id];
    }

    /**
     * Get the CSS class for a cell.
     * Optimized to use string concatenation for static parts.
     */
    protected getCellClass(row: T, column: GridTableColumnDef<T>): string {
        // Start with static base classes
        let classes = 'lib-grid-table-cell data-cell';

        if (column.cellClass) {
            if (typeof column.cellClass === 'function') {
                const customClass = column.cellClass(row);
                if (customClass) classes += ' ' + customClass;
            } else {
                classes += ' ' + column.cellClass;
            }
        }

        if (this.isEditing(row, column)) {
            classes += ' editing';
        }

        return classes;
    }

    // Bound methods for cell context (created once, not on every render)
    private readonly boundCancelEdit = () => this.cancelEdit();

    /**
     * Get the context for a cell template.
     * Uses caching to avoid creating new objects on every change detection cycle.
     * Cache is invalidated when dataSource reference changes.
     */
    protected getCellContext(
        row: T,
        column: GridTableColumnDef<T>,
        rowIndex: number,
    ): GridTableCellContext<T> {
        // Clear cache if dataSource changed (new array reference)
        const currentDataSource = this.dataSource();
        if (this.lastDataSourceRef !== currentDataSource) {
            this.cellContextCache.clear();
            this.lastDataSourceRef = currentDataSource;
        }

        const rowKey = this.rowKey()(row);
        const cacheKey = `${rowKey}:${column.id}`;

        // Check cache first
        let context = this.cellContextCache.get(cacheKey);

        if (!context) {
            // Create new context with stable function references
            context = {
                $implicit: row,
                row,
                rowIndex,
                column,
                isEditing: false,
                hasFocus: false,
                isSelected: false,
                startEdit: () => this.startEdit(row, column),
                cancelEdit: this.boundCancelEdit,
                saveEdit: (value: unknown) => this.saveEdit(row, column, value),
            };
            this.cellContextCache.set(cacheKey, context);
        }

        // Update mutable state properties (these change frequently)
        const editState = this.editState();
        const rowState = this.rowStates().get(rowKey);
        context.isEditing =
            editState.isActive && editState.rowKey === rowKey && editState.columnId === column.id;
        context.hasFocus = rowState?.focused ?? false;
        context.isSelected = rowState?.selected ?? false;
        context.rowIndex = rowIndex;

        return context;
    }

    /**
     * Get ARIA column index (1-based, accounting for checkbox column).
     */
    protected getAriaColIndex(colIndex: number): number {
        return this.selectionMode() === 'multi' ? colIndex + 2 : colIndex + 1;
    }

    /**
     * Check if a row should be rendered as full-width.
     */
    protected checkIsFullWidthRow(row: T): boolean {
        const fn = this.isFullWidthRow();
        return fn ? fn(row) : false;
    }

    /**
     * Check if a row can be selected (shows checkbox).
     * Returns true by default if no isRowSelectable function is provided.
     */
    protected checkIsRowSelectable(row: T): boolean {
        const fn = this.isRowSelectable();
        return fn ? fn(row) : true;
    }

    /**
     * Get the CSS class for a full-width row.
     */
    protected getFullWidthRowClass(row: T): string {
        const classes = ['data-row', 'full-width-row'];
        const customClass = this.fullWidthRowClass();

        if (typeof customClass === 'function') {
            const result = customClass(row);
            if (result) classes.push(result);
        } else if (customClass) {
            classes.push(customClass);
        }

        return classes.join(' ');
    }

    /**
     * Get the context for a full-width row template.
     */
    protected getFullWidthRowContext(row: T, rowIndex: number): GridTableFullWidthRowContext<T> {
        return {
            $implicit: row,
            row,
            rowIndex,
            colSpan: this.totalColumnCount(),
        };
    }

    // ==================== Event Handlers ====================

    /**
     * Handle select-all checkbox change.
     *
     * none → all, all → none, partial → all — see
     * `LibGridTableSelectionService.setAllSelected`. "All" is the loaded page:
     * only the displayed rows the host marks selectable.
     */
    protected onSelectAllChange(checked: boolean): void {
        this.emitSelectionChange(this.selectionService.setAllSelected(checked));
    }

    /**
     * Handle row checkbox change.
     */
    protected onRowCheckboxChange(row: T, checked: boolean): void {
        const key = this.rowKey()(row);
        if (checked) {
            this.selectionService.select(key);
            this.emitSelectionChange('select', row);
        } else {
            this.selectionService.deselect(key);
            this.emitSelectionChange('deselect', row);
        }
    }

    /**
     * Handle row click for selection.
     */
    protected onRowClick(row: T, event: MouseEvent): void {
        // In two-stage mode every selectable row's clicks are decided by the
        // capture-phase handler in setupEventInterceptors — a stage-1 click
        // never reaches here, and a stage-2 click must leave selection alone.
        if (this.rowActivation() === 'two-stage' && this.checkIsRowSelectable(row)) {
            return;
        }

        // Skip if this click follows a drag selection (selection was already handled)
        if (this.skipNextClick) {
            this.skipNextClick = false;
            return;
        }

        const target = event.target as HTMLElement;

        // Skip selection for non-selectable rows (e.g., full-width header rows)
        if (!this.checkIsRowSelectable(row)) {
            return;
        }

        // Checkboxes always use their own handler
        if (target.closest('lib-checkbox')) {
            return;
        }

        // When modifier keys are held, allow row selection even when clicking on
        // buttons/inputs (enables Shift+click and Ctrl+click on editable cells)
        const hasModifier = event.shiftKey || event.ctrlKey || event.metaKey;

        if (
            !hasModifier &&
            (target.closest('button') || target.closest('input') || target.closest('a'))
        ) {
            return;
        }

        const key = this.rowKey()(row);
        this.selectionService.handleClick(key, event);

        this.emitSelectionChange(this.clickAction(event), row);

        // Toggle row expansion if enabled
        if (this.expandRowOnClick() && this.expandedRowTemplate()) {
            this.toggleRowExpansion(key);
        }
    }

    /**
     * Toggle the expansion state of a row.
     */
    protected toggleRowExpansion(key: string | number): void {
        const current = this.expandedRowKeys();
        const next = new Set(current);
        if (next.has(key)) {
            next.delete(key);
        } else {
            next.add(key);
        }
        this.expandedRowKeys.set(next);
    }

    /**
     * Check if a row is expanded.
     */
    protected isRowExpanded(key: string | number): boolean {
        return this.expandedRowKeys().has(key);
    }

    /**
     * Handle double-click on a cell to start editing.
     */
    protected onCellDoubleClick(row: T, column: GridTableColumnDef<T>): void {
        if (column.editable) {
            this.startEdit(row, column);
        }
    }

    /**
     * Handle cell activation from GridCellWidget.
     */
    protected onCellActivate(
        event: KeyboardEvent | FocusEvent | undefined,
        row: T,
        column: GridTableColumnDef<T>,
    ): void {
        if (column.editable) {
            this.startEdit(row, column);
        }
    }

    /**
     * Handle cell deactivation from GridCellWidget.
     */
    protected onCellDeactivate(
        event: KeyboardEvent | FocusEvent | undefined,
        _row: T,
        _column: GridTableColumnDef<T>,
    ): void {
        // If escape was pressed, cancel without saving
        if (event instanceof KeyboardEvent && event.key === 'Escape') {
            this.cancelEdit();
        }
        // Otherwise the edit should have been saved already
    }

    /**
     * Handle sort change from header.
     */
    protected onHeaderSortChange(
        column: GridTableColumnDef<T>,
        direction: ColumnSortDirection,
    ): void {
        this.sortState.set({
            active: column.id,
            direction,
        });

        this.sortChange.emit({
            active: column.id,
            direction,
        });
    }

    /**
     * Header action button — click, and Enter/Space (which the grid turns
     * into a click, see handleCellActivation).
     */
    protected onHeaderActionClick(column: GridTableColumnDef<T>, event: MouseEvent): void {
        this.headerAction.emit({ column, anchor: event.currentTarget as HTMLElement });
    }

    /**
     * Handle filter click from header.
     */
    protected onHeaderFilterClick(_column: GridTableColumnDef<T>): void {
        // Emit event or open filter overlay
        // This is a placeholder - actual filter implementation depends on requirements
    }

    /**
     * Handle grid keydown for custom behaviors.
     * Angular Aria Grid handles keyboard navigation, this is for additional behaviors.
     */
    protected onGridKeydown(event: KeyboardEvent): void {
        // Handle Shift+Arrow for range selection
        if (
            event.shiftKey &&
            this.enableRangeSelection() &&
            this.selectionMode() === 'multi' &&
            (event.key === 'ArrowUp' || event.key === 'ArrowDown')
        ) {
            // The Grid directive handles navigation, but we need to extend selection
            // We'll handle this in the focus change callback
        }

        // Tab exits the table - let it bubble
        if (event.key === 'Tab') {
            return;
        }
    }

    // Track pending focus update to batch with requestAnimationFrame
    private pendingFocusUpdate: number | null = null;

    /**
     * Handle focus changes for row tracking (NOT selection).
     * Selection happens on click, not on focus change.
     * Uses requestAnimationFrame to batch updates for performance.
     */
    protected onGridFocusChange(_event: Event): void {
        // Cancel any pending update
        if (this.pendingFocusUpdate !== null) {
            cancelAnimationFrame(this.pendingFocusUpdate);
        }

        // Schedule update on next animation frame to batch rapid focus changes
        this.pendingFocusUpdate = requestAnimationFrame(() => {
            this.pendingFocusUpdate = null;

            const activeElement = document.activeElement;
            if (!activeElement) return;

            const rowElement = activeElement.closest('tr[data-row-index]');
            if (!rowElement) return;

            const dataIndexStr = rowElement.getAttribute('data-row-index');
            if (dataIndexStr === null) return;

            const dataIndex = parseInt(dataIndexStr, 10);
            const data = this.dataSource();

            if (dataIndex >= 0 && dataIndex < data.length) {
                const row = data[dataIndex];
                const key = this.rowKey()(row);

                // Only update focus tracking, not selection
                const colElement = activeElement.closest('[ngGridCell]');
                const colIndex = colElement
                    ? Array.from(rowElement.querySelectorAll('[ngGridCell]')).indexOf(colElement)
                    : 0;

                this.selectionService.setFocus(key, colIndex);
            }
        });
    }

    /**
     * Handle bulk action click.
     */
    protected onBulkActionClick(action: GridTableBulkAction<T>): void {
        const selectedRows = this.selectionService.getSelectedRows();
        action.action(selectedRows);
    }

    /**
     * Check if a bulk action is disabled.
     */
    protected isBulkActionDisabled(action: GridTableBulkAction<T>): boolean {
        if (typeof action.disabled === 'function') {
            return action.disabled(this.selectionService.getSelectedRows());
        }
        return action.disabled ?? false;
    }

    /**
     * Bulk actions mapped to {@link LibMenuItem}s for `lib-menu`. Re-resolves each
     * action's disabled state whenever the selection changes (depends on
     * `selectedKeys`); the original action travels in `data`.
     */
    protected readonly bulkMenuItems = computed<LibMenuItem[]>(() => {
        this.selectedKeys();
        return this.bulkActions().map(action => ({
            label: action.label,
            icon: action.icon,
            disabled: this.isBulkActionDisabled(action),
            data: action,
        }));
    });

    /** lib-menu click handler — runs the action carried in the item's `data`. */
    protected onBulkMenuItemClick(event: LibMenuClickEvent<GridTableBulkAction<T>>): void {
        if (event.data) {
            this.onBulkActionClick(event.data);
        }
    }

    // ==================== Edit Methods ====================

    /**
     * Start editing a cell.
     */
    startEdit(row: T, column: GridTableColumnDef<T>): void {
        if (!column.editable) return;

        const key = this.rowKey()(row);
        const currentValue = this.getCellValue(row, column);

        this.editState.set({
            rowKey: key,
            columnId: column.id,
            isActive: true,
            originalValue: currentValue,
        });
    }

    /**
     * Cancel editing without saving.
     */
    cancelEdit(): void {
        this.editState.set({
            rowKey: null,
            columnId: null,
            isActive: false,
        });
    }

    /**
     * Save the current edit.
     */
    saveEdit(row: T, column: GridTableColumnDef<T>, value: unknown): void {
        const state = this.editState();
        const previousValue = state.originalValue;

        this.cellEdit.emit({
            row,
            rowKey: this.rowKey()(row),
            columnId: column.id,
            value,
            previousValue,
        });

        this.cancelEdit();
    }

    // ==================== Virtual Scroll Methods ====================

    /**
     * Clears the virtual scroll height cache.
     * Call this after window resize or major layout changes.
     */
    clearHeightCache(): void {
        this.virtualScrollDirective()?.clearHeightCache();
    }

    /**
     * Invalidates the height cache for specific rows.
     * Call this when row content has changed (e.g., after expansion/collapse).
     *
     * @param keys Row keys to invalidate
     */
    invalidateRowHeights(keys: (string | number)[]): void {
        this.virtualScrollDirective()?.invalidateRowHeights(keys);
    }

    /**
     * Manually set the height for a specific row.
     * Useful for expandable rows where the expanded height is known.
     *
     * @param key Row key
     * @param height Height in pixels
     */
    setRowHeight(key: string | number, height: number): void {
        this.virtualScrollDirective()?.setRowHeight(key, height);
    }

    /**
     * Scroll to a specific row index.
     *
     * @param index Row index to scroll to
     * @param behavior Scroll behavior ('auto' or 'smooth')
     */
    scrollToRowIndex(index: number, behavior: ScrollBehavior = 'auto'): void {
        this.virtualScrollDirective()?.scrollToIndex(index, behavior);
    }

    /**
     * Get the currently visible row index.
     */
    getVisibleRowIndex(): number {
        return this.virtualScrollDirective()?.getVisibleRowIndex() ?? 0;
    }

    // ==================== Private Methods ====================

    /**
     * Emit selection change event.
     */
    private emitSelectionChange(action: GridTableSelectionChange<T>['action'], source?: T): void {
        this.selectionChange.emit({
            selected: this.selectionService.getSelectedRows(),
            selectedKeys: this.selectionService.selectedKeys(),
            source,
            action,
        });
    }

    /**
     * Compare two sets for equality.
     */
    private setsAreEqual(a: Set<unknown>, b: Set<unknown>): boolean {
        if (a.size !== b.size) return false;
        for (const item of a) {
            if (!b.has(item)) return false;
        }
        return true;
    }
}
