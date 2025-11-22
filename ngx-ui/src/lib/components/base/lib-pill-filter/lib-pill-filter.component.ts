import {
    Component,
    ChangeDetectionStrategy,
    ChangeDetectorRef,
    input,
    output,
    signal,
    computed,
    effect,
    ViewChild,
    ViewChildren,
    QueryList,
    ElementRef,
    TemplateRef,
    inject,
    HostListener,
    Directive,
    Input,
    AfterViewInit,
    OnDestroy,
    ViewEncapsulation,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { TreeKeyManager, TreeKeyManagerItem } from '@angular/cdk/a11y';
import { CdkListboxModule } from '@angular/cdk/listbox';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import {
    PillFilterOption,
    PillFilterChangeEvent,
} from './lib-pill-filter.types';
import { GoCdkPopoverDirective } from '../lib-cdk-popover/go-cdk-popover.directive';
import { LibToolTipDirective } from '../lib-tooltip/lib-tooltip.directive';
import { BreakpointService } from '../../../services/breakpoint/breakpoint.service';
import { toSignal } from '@angular/core/rxjs-interop';
import { LibPillFilterBaseComponent } from './lib-pill-filter-base.component';

/**
 * Directive for tree items - implements TreeKeyManagerItem
 */
@Directive({
    selector: '[libPillFilterTreeItem]',
    standalone: true,
    host: {
        '[attr.tabindex]': '_tabIndex',
    },
})
export class LibPillFilterTreeItemDirective implements TreeKeyManagerItem {
    private elementRef = inject(ElementRef<HTMLElement>);
    private cdr = inject(ChangeDetectorRef);

    @Input() option!: PillFilterOption;
    @Input() level = 1;
    @Input() parent: LibPillFilterTreeItemDirective | null = null;

    children: LibPillFilterTreeItemDirective[] = [];
    onSelect!: (option: PillFilterOption) => void;
    onExpand!: (option: PillFilterOption) => void;
    onCollapse!: (option: PillFilterOption) => void;
    isSelectedFn!: (option: PillFilterOption) => boolean;
    isExpandedFn!: (option: PillFilterOption) => boolean;

    _tabIndex = -1;

    get isExpandable(): boolean {
        return (
            !!this.option?.isPrimary &&
            !!this.option?.children &&
            this.option.children.length > 0
        );
    }

    get isDisabled(): boolean {
        return this.option?.disabled || false;
    }

    get isExpanded(): boolean {
        return this.isExpandedFn ? this.isExpandedFn(this.option) : false;
    }

    activate(): void {
        if (!this.isDisabled && this.onSelect) {
            this.onSelect(this.option);
        }
    }

    collapse(): void {
        if (
            this.isExpandable &&
            this.isExpandedFn &&
            this.isExpandedFn(this.option) &&
            this.onCollapse
        ) {
            this.onCollapse(this.option);
        }
    }

    expand(): void {
        if (
            this.isExpandable &&
            this.isExpandedFn &&
            !this.isExpandedFn(this.option) &&
            this.onExpand
        ) {
            this.onExpand(this.option);
        }
    }

    focus(): void {
        this.makeFocusable();
        this.elementRef.nativeElement.focus();
    }

    getChildren(): TreeKeyManagerItem[] {
        if (this.isExpandedFn && this.isExpandedFn(this.option)) {
            return this.children;
        }
        return [];
    }

    getLabel(): string {
        return this.option?.label || '';
    }

    getParent(): TreeKeyManagerItem | null {
        return this.parent;
    }

    makeFocusable(): void {
        if (this._tabIndex !== 0) {
            this._tabIndex = 0;
            this.cdr.markForCheck();
        }
    }

    unfocus(): void {
        if (this._tabIndex !== -1) {
            this._tabIndex = -1;
            this.cdr.markForCheck();
        }
    }
}

/**
 * Unified pill filter component supporting both flat and hierarchical options
 * with proper WCAG AA accessibility using Angular CDK a11y primitives.
 *
 * Features:
 * - Auto-detects hierarchical vs flat structure
 * - Uses TreeKeyManager for hierarchical (role="tree")
 * - Uses FocusKeyManager for flat (role="listbox")
 * - Optional search functionality
 * - Single or multi-select modes
 * - Full keyboard navigation
 * - Proper ARIA attributes
 */
@Component({
    selector: 'lib-pill-filter',
    standalone: true,
    imports: [
        CommonModule,
        FormsModule,
        MatIconModule,
        MatInputModule,
        MatFormFieldModule,
        MatButtonModule,
        MatCheckboxModule,
        CdkListboxModule,
        GoCdkPopoverDirective,
        LibToolTipDirective,
        LibPillFilterTreeItemDirective,
        LibPillFilterBaseComponent,
    ],
    templateUrl: './lib-pill-filter.component.html',
    styleUrls: ['./lib-pill-filter.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
})
export class LibPillFilterComponent implements AfterViewInit, OnDestroy {
    private breakpointService = inject(BreakpointService);
    private cdr = inject(ChangeDetectorRef);
    private destroy$ = new Subject<void>();

    // Key manager for hierarchical navigation
    private treeKeyManager?: TreeKeyManager<LibPillFilterTreeItemDirective>;

    @ViewChild('menuTemplate', { static: true })
    menuTemplate?: TemplateRef<unknown>;
    @ViewChild('searchInput') searchInput?: ElementRef<HTMLInputElement>;
    @ViewChild('popoverDirective') popoverDirective?: GoCdkPopoverDirective;

    @ViewChildren(LibPillFilterTreeItemDirective)
    treeItems?: QueryList<LibPillFilterTreeItemDirective>;

    // === Core Configuration ===
    /** Icon to display on the filter button */
    icon = input<string>('filter_list');

    /** Label shown when no selection is made */
    label = input<string>('Filter');

    /** All available filter options */
    options = input<PillFilterOption[]>([]);

    /** Currently selected values */
    value = input<string[]>([]);

    /** Whether the filter is disabled */
    disabled = input<boolean>(false);

    /** Whether to show the search input */
    searchable = input<boolean>(false);

    /** Placeholder for the search input */
    searchPlaceholder = input<string>('Search...');

    /** Whether to allow multiple selections */
    multiSelect = input<boolean>(true);

    /** Maximum height of the menu (in pixels) */
    maxMenuHeight = input<string>('350px');

    /** Template for custom footer actions */
    footerTemplate = input<TemplateRef<unknown> | undefined>();

    /** Whether to show a "Clear All" button in the footer */
    showClearButton = input<boolean>(false);

    /** Label for the clear button */
    clearButtonLabel = input<string>('Clear');

    /** Whether to show a "Close" button in the footer */
    showCloseButton = input<boolean>(false);

    /** Label for the close button */
    closeButtonLabel = input<string>('Close');

    // === Outputs ===
    /** Emitted when the selection changes */
    valueChange = output<string[]>();

    /** Emitted with detailed change information */
    onChange = output<PillFilterChangeEvent>();

    /** Emitted when the close button is clicked */
    closeClicked = output<void>();

    // === Internal State ===
    protected searchQuery = signal<string>('');
    protected menuOpen = signal<boolean>(false);
    protected selectedSet = signal<Set<string>>(new Set());
    protected expandedCategories = signal<Set<string>>(new Set());
    private focusedOptionValue = signal<string | null>(null);

    // Viewport tracking for responsive behavior
    private viewportHeight = signal<number>(
        typeof window !== 'undefined' ? window.innerHeight : 1000,
    );
    private viewportWidth = signal<number>(
        typeof window !== 'undefined' ? window.innerWidth : 1000,
    );

    // Responsive state from breakpoint service
    private responsive = toSignal(this.breakpointService.responsive$, {
        initialValue: {
            isXSmall: false,
            isSmall: false,
            isMedium: false,
            isLarge: false,
            isXLarge: false,
            isHandset: false,
            isTablet: false,
            isWeb: false,
            isHandsetPortrait: false,
            isHandsetLandscape: false,
            isTabletPortrait: false,
            isTabletLandscape: false,
            currentBreakpoint: 'Unknown',
        },
    });

    // === Auto-detection and ARIA Configuration ===

    /** Auto-detect if options are hierarchical */
    protected isHierarchical = computed(() =>
        this.options().some(
            opt => opt.isPrimary && opt.children && opt.children.length > 0,
        ),
    );

    /** Determine appropriate ARIA role for the container */
    protected ariaRole = computed(() =>
        this.isHierarchical() ? 'tree' : 'listbox',
    );

    /** Determine appropriate ARIA role for items */
    protected itemRole = computed(() =>
        this.isHierarchical() ? 'treeitem' : 'option',
    );

    /** Unique ID for ARIA relationships */
    protected listboxId = `pill-filter-${Math.random()
        .toString(36)
        .substring(2, 11)}`;

    // === Computed Values ===

    protected hasSelection = computed(() => this.selectedSet().size > 0);

    protected isConstrainedHeight = computed(() => {
        const height = this.viewportHeight();
        const isSmallDevice = this.responsive().isHandset;
        return height <= 600 || isSmallDevice;
    });

    protected isFullScreen = computed(() => {
        const width = this.viewportWidth();
        const height = this.viewportHeight();
        const isHandset = this.responsive().isHandset;

        return (
            width < 480 ||
            height < 400 ||
            (isHandset && (width < 600 || height < 500))
        );
    });

    protected responsiveMaxHeight = computed(() => {
        if (this.isFullScreen()) {
            return `${this.viewportHeight()}px`;
        }
        if (!this.isConstrainedHeight()) {
            return this.maxMenuHeight();
        }
        const viewportH = this.viewportHeight();
        const reservedSpace = 140;
        const availableHeight = viewportH - reservedSpace;

        if (viewportH < 400) {
            return `${viewportH - 80}px`;
        }

        return `${Math.max(220, availableHeight)}px`;
    });

    protected displayLabel = computed(() => {
        // Count only leaf selections (exclude primary parents in hierarchical mode)
        const selectedValues = Array.from(this.selectedSet());
        const leafSelections = selectedValues.filter(value => {
            const option = this.findOption(value);
            // Include if not a primary parent, or if it is but has no selected children
            return !option?.isPrimary || !option?.children?.length;
        });

        const count = leafSelections.length;
        if (count === 0) return this.label();
        if (count === 1) {
            const option = this.findOption(leafSelections[0]);
            return option?.label || this.label();
        }
        // Multi-select: show label prefix for clarity
        return `${this.label()}: ${count} selected`;
    });

    protected filteredOptions = computed(() => {
        const query = this.searchQuery().toLowerCase().trim();
        if (!query) return this.options();
        return this.filterOptions(this.options(), query);
    });

    constructor() {
        // Sync value input with internal selected set
        effect(() => {
            this.selectedSet.set(new Set(this.value()));
        });
    }

    ngAfterViewInit(): void {
        // Initialize TreeKeyManager only for hierarchical structures
        // Flat lists use CDK listbox which handles focus management automatically
        if (this.isHierarchical()) {
            this.setupTreeKeyManager();
            this.treeItems?.changes
                .pipe(takeUntil(this.destroy$))
                .subscribe(() => {
                    this.setupTreeKeyManager();
                });
        }
    }

    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
        this.treeKeyManager?.destroy();
    }

    // === TreeKeyManager Setup (Hierarchical) ===

    private setupTreeKeyManager(): void {
        if (!this.treeItems) return;

        const items = this.treeItems.toArray();

        // Set up callbacks for each tree item
        items.forEach(item => {
            item.onSelect = option => this.handleItemSelect(option);
            item.onExpand = option => this.handleItemExpand(option);
            item.onCollapse = option => this.handleItemCollapse(option);
            item.isSelectedFn = option => this.isSelected(option);
            item.isExpandedFn = option => this.isExpanded(option);
        });

        // Build parent-child relationships
        const primaryItems = items.filter(
            item => item.level === 1 && item.option.isPrimary,
        );
        const childItems = items.filter(item => item.level === 2);

        primaryItems.forEach(parentItem => {
            parentItem.children = childItems.filter(
                child => child.option.parent === parentItem.option.value,
            );
            parentItem.children.forEach(child => {
                child.parent = parentItem;
            });
        });

        const previouslyFocusedValue = this.focusedOptionValue();

        // Initialize TreeKeyManager
        this.treeKeyManager = new TreeKeyManager(items, {
            horizontalOrientation: 'ltr',
            skipPredicate: item => item.isDisabled,
            typeAheadDebounceInterval: 200,
            trackBy: item => item.option.value,
        });

        // Set initial active item for roving tabindex
        if (items.length > 0) {
            let itemIndexToFocus = 0;

            if (previouslyFocusedValue) {
                const previousItemIndex = items.findIndex(
                    item => item.option.value === previouslyFocusedValue,
                );
                if (previousItemIndex !== -1) {
                    itemIndexToFocus = previousItemIndex;
                }
            }

            this.treeKeyManager.focusItem(itemIndexToFocus, {
                emitChangeEvent: false,
            });
            this.focusedOptionValue.set(items[itemIndexToFocus].option.value);
        }

        this.cdr.markForCheck();
    }

    // === Event Handlers ===

    private handleItemSelect(option: PillFilterOption): void {
        const syntheticEvent = {
            stopPropagation: () => {},
            preventDefault: () => {},
        } as Event;
        this.toggleOption(option, syntheticEvent);
    }

    private handleItemExpand(option: PillFilterOption): void {
        const syntheticEvent = {
            stopPropagation: () => {},
            preventDefault: () => {},
        } as Event;
        this.toggleExpansion(option, syntheticEvent);
    }

    private handleItemCollapse(option: PillFilterOption): void {
        const syntheticEvent = {
            stopPropagation: () => {},
            preventDefault: () => {},
        } as Event;
        this.toggleExpansion(option, syntheticEvent);
    }

    @HostListener('window:resize')
    onWindowResize(): void {
        if (typeof window !== 'undefined') {
            this.viewportHeight.set(window.innerHeight);
            this.viewportWidth.set(window.innerWidth);
        }
    }

    protected toggleMenu(): void {
        if (this.menuOpen()) {
            this.closeMenu();
        } else {
            this.openMenu();
        }
    }

    protected openMenu(): void {
        this.popoverDirective?.show();
    }

    protected closeMenu(): void {
        this.popoverDirective?.hide();
        this.searchQuery.set('');
        this.focusedOptionValue.set(null);
    }

    protected onPopoverOpened(): void {
        this.menuOpen.set(true);

        if (this.searchable()) {
            setTimeout(() => {
                this.searchInput?.nativeElement.focus();
            }, 0);
        }
    }

    protected onPopoverClosed(): void {
        this.menuOpen.set(false);
    }

    protected clearSelection(event?: Event): void {
        if (event) {
            event.stopPropagation();
        }
        this.selectedSet.set(new Set());
        this.emitChange();
    }

    protected onCloseClick(): void {
        this.closeMenu();
        this.closeClicked.emit();
    }

    protected onListboxValueChange(event: { value: readonly string[] }): void {
        // CDK listbox emits value change events
        const newSelected = new Set(event.value);
        this.selectedSet.set(newSelected);
        this.emitChange();

        // Close overlay on single-select (like mat-select)
        if (!this.multiSelect()) {
            this.closeMenu();
        }
    }

    protected onListboxOptionClick(
        option: PillFilterOption,
        event: MouseEvent,
    ): void {
        // For single-select: close overlay even when clicking already selected option
        // CDK listbox won't emit value change if value didn't change, so we handle it here
        if (!this.multiSelect() && this.isSelected(option)) {
            this.closeMenu();
        }
    }

    protected onListboxOptionKeydown(
        option: PillFilterOption,
        event: KeyboardEvent,
    ): void {
        // For single-select: close overlay when pressing space/enter on already selected option
        // CDK listbox won't emit value change if value didn't change, so we handle it here
        if (!this.multiSelect() && this.isSelected(option)) {
            if (event.key === ' ' || event.key === 'Enter') {
                // Small delay to let CDK listbox process the event first
                setTimeout(() => this.closeMenu(), 0);
            }
        }
    }

    protected toggleOption(option: PillFilterOption, event: Event): void {
        event.stopPropagation();
        event.preventDefault();

        if (option.disabled) return;

        // Single-select mode - always select the clicked option and close
        if (!this.multiSelect()) {
            const newSelected = new Set<string>();
            newSelected.add(option.value);

            this.selectedSet.set(newSelected);
            this.emitChange(option);

            // Close overlay on single-select (like mat-select)
            this.closeMenu();
            return;
        }

        // Multi-select mode
        const newSelected = new Set(this.selectedSet());

        if (option.isPrimary && option.children) {
            // Toggle parent option
            const isParentSelected = newSelected.has(option.value);
            const anyChildSelected = option.children.some(child =>
                newSelected.has(child.value),
            );

            if (isParentSelected || anyChildSelected) {
                option.children.forEach(child =>
                    newSelected.delete(child.value),
                );
                newSelected.delete(option.value);
            } else {
                option.children.forEach(child => newSelected.add(child.value));
                newSelected.add(option.value);
            }
        } else {
            // Toggle child or flat option
            if (newSelected.has(option.value)) {
                newSelected.delete(option.value);
                if (option.parent) {
                    newSelected.delete(option.parent);
                }
            } else {
                newSelected.add(option.value);
                if (option.parent) {
                    const parentOption = this.findOption(option.parent);
                    if (parentOption?.children) {
                        const allSiblingsSelected = parentOption.children.every(
                            child =>
                                child.value === option.value ||
                                newSelected.has(child.value),
                        );
                        if (allSiblingsSelected) {
                            newSelected.add(option.parent);
                        }
                    }
                }
            }
        }

        this.selectedSet.set(newSelected);
        this.emitChange(option);
    }

    protected isSelected(option: PillFilterOption): boolean {
        return this.selectedSet().has(option.value);
    }

    protected isIndeterminate(option: PillFilterOption): boolean {
        if (!option.isPrimary || !option.children) return false;

        const selected = this.selectedSet();
        const selectedChildren = option.children.filter(child =>
            selected.has(child.value),
        );

        return (
            selectedChildren.length > 0 &&
            selectedChildren.length < option.children.length
        );
    }

    protected isExpanded(option: PillFilterOption): boolean {
        return this.expandedCategories().has(option.value);
    }

    protected toggleExpansion(option: PillFilterOption, event: Event): void {
        event.stopPropagation();
        event.preventDefault();

        const expanded = new Set(this.expandedCategories());
        const wasExpanded = expanded.has(option.value);

        if (wasExpanded) {
            expanded.delete(option.value);
        } else {
            expanded.add(option.value);
        }
        this.expandedCategories.set(expanded);

        // Restore focus after expansion changes DOM
        setTimeout(() => {
            if (this.treeItems && this.treeKeyManager) {
                const items = this.treeItems.toArray();
                const itemIndex = items.findIndex(
                    item => item.option.value === option.value,
                );
                if (itemIndex !== -1) {
                    this.treeKeyManager.focusItem(itemIndex, {
                        emitChangeEvent: false,
                    });
                }
            }
        }, 0);
    }

    protected getCategoryCountText(option: PillFilterOption): string {
        if (!option.isPrimary || !option.children) return '';

        const selected = this.selectedSet();
        const selectedCount = option.children.filter(child =>
            selected.has(child.value),
        ).length;

        if (selectedCount === 0) {
            return '';
        }
        return `${selectedCount} Selected`;
    }

    private emitChange(toggledOption?: PillFilterOption): void {
        const value = Array.from(this.selectedSet());
        this.valueChange.emit(value);
        this.onChange.emit({ value, toggledOption });
    }

    private findOption(value: string): PillFilterOption | undefined {
        const find = (
            options: PillFilterOption[],
        ): PillFilterOption | undefined => {
            for (const option of options) {
                if (option.value === value) return option;
                if (option.children) {
                    const found = find(option.children);
                    if (found) return found;
                }
            }
            return undefined;
        };
        return find(this.options());
    }

    private filterOptions(
        options: PillFilterOption[],
        query: string,
    ): PillFilterOption[] {
        const filtered: PillFilterOption[] = [];

        for (const option of options) {
            const matchesQuery =
                option.label.toLowerCase().includes(query) ||
                option.value.toLowerCase().includes(query) ||
                option.description?.toLowerCase().includes(query);

            const filteredChildren = option.children
                ? this.filterOptions(option.children, query)
                : [];

            if (matchesQuery || filteredChildren.length > 0) {
                filtered.push({
                    ...option,
                    children:
                        filteredChildren.length > 0
                            ? filteredChildren
                            : option.children,
                });
            }
        }

        return filtered;
    }

    protected onSearchKeydown(event: KeyboardEvent): void {
        // Search input keyboard handling - Tab moves to options
    }

    protected onRowClick(option: PillFilterOption, event: Event): void {
        event.stopPropagation();
        event.preventDefault();

        if (option.disabled) return;

        this.focusedOptionValue.set(option.value);
        this.toggleOption(option, event);
    }

    protected onChevronClick(option: PillFilterOption, event: Event): void {
        event.stopPropagation();
        event.preventDefault();

        this.toggleExpansion(option, event);
    }

    protected onCheckboxChange(option: PillFilterOption, event: any): void {
        if (option.disabled) return;

        this.focusedOptionValue.set(option.value);

        const syntheticEvent = {
            stopPropagation: () => {},
            preventDefault: () => {},
        } as Event;

        this.toggleOption(option, syntheticEvent);

        // Restore focus to row after checkbox interaction (only needed for tree)
        if (this.isHierarchical()) {
            setTimeout(() => {
                if (this.treeItems && this.treeKeyManager) {
                    const items = this.treeItems.toArray();
                    const itemIndex = items.findIndex(
                        item => item.option.value === option.value,
                    );
                    if (itemIndex !== -1) {
                        this.treeKeyManager.focusItem(itemIndex);
                    }
                }
            }, 0);
        }
    }

    protected onRowKeydown(
        option: PillFilterOption,
        event: KeyboardEvent,
    ): void {
        // For hierarchical (tree), handle keyboard nav with TreeKeyManager
        // For flat (listbox), CDK listbox handles keyboard nav automatically
        if (this.isHierarchical()) {
            // Allow Tab to move focus naturally
            if (event.key === 'Tab') {
                return;
            }

            this.focusedOptionValue.set(option.value);

            if (this.treeKeyManager) {
                this.treeKeyManager.onKeydown(event);
            }
        }
        // For flat listbox: no manual handling needed, CDK does it all
    }

    protected onButtonKeydown(
        option: PillFilterOption,
        event: KeyboardEvent,
    ): void {
        const key = event.key;

        if (key === ' ' || key === 'Enter') {
            event.stopPropagation();
            return;
        }

        if (
            key === 'ArrowUp' ||
            key === 'ArrowDown' ||
            key === 'ArrowLeft' ||
            key === 'ArrowRight' ||
            key === 'Home' ||
            key === 'End'
        ) {
            event.stopPropagation();
            this.onRowKeydown(option, event);
            return;
        }
    }

    protected trackByValue(_index: number, option: PillFilterOption): string {
        return option.value;
    }

    protected getTabIndex(option: PillFilterOption): number {
        // Tabindex is managed by the key managers via directives
        return -1;
    }
}
