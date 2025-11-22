import {
    Component,
    ChangeDetectionStrategy,
    input,
    computed,
    signal,
    ComponentRef,
    ChangeDetectorRef,
    inject,
    NgZone,
} from '@angular/core';
import { NG_VALUE_ACCESSOR } from '@angular/forms';
import { MatFormFieldControl } from '@angular/material/form-field';
import { ComponentPortal } from '@angular/cdk/portal';
import { TreeKeyManager, TreeKeyManagerItem } from '@angular/cdk/a11y';
import { LibSelectBase, TreeSelectOption } from './lib-select-base.component';
import { LibTreeSelectPanelComponent } from './lib-tree-select-panel.component';

export interface TreeSelectConfig {
    /** Global setting: allow parent items to be selectable */
    allowParentSelection?: boolean;
    /** Whether to auto-expand all nodes */
    autoExpand?: boolean;
    /** Whether to show checkboxes for multi-select */
    showCheckboxes?: boolean;
}

/**
 * Wrapper class for tree select options that implements TreeKeyManagerItem
 * for proper tree keyboard navigation (left/right arrow navigation, parent-child relationships)
 */
class TreeSelectItemWrapper<T = any> implements TreeKeyManagerItem {
    parent: TreeSelectItemWrapper<T> | null = null;
    children: TreeSelectItemWrapper<T>[] = [];

    constructor(
        public option: TreeSelectOption<T>,
        private cdr: ChangeDetectorRef,
        private onExpandFn: (option: TreeSelectOption<T>) => void,
        private onCollapseFn: (option: TreeSelectOption<T>) => void,
        private isExpandedFn: (option: TreeSelectOption<T>) => boolean,
    ) {}

    get isExpandable(): boolean {
        return !!(this.option.children && this.option.children.length > 0);
    }

    get isExpanded(): boolean {
        return this.isExpandedFn(this.option);
    }

    /**
     * Always return false so disabled options can be navigated to via keyboard.
     * The actual disabled state is checked in the option itself and prevents selection.
     * This improves accessibility by allowing users to discover all options.
     */
    get isDisabled(): boolean {
        return false;
    }

    activate(): void {
        // Activation is handled by the component's handleSelection method
    }

    collapse(): void {
        if (this.isExpandable && this.isExpanded) {
            this.onCollapseFn(this.option);
        }
    }

    expand(): void {
        if (this.isExpandable && !this.isExpanded) {
            this.onExpandFn(this.option);
        }
    }

    focus(): void {
        // Focus is managed via aria-activedescendant, no DOM focus needed
    }

    unfocus(): void {
        // Focus is managed via aria-activedescendant, no DOM unfocus needed
    }

    getChildren(): TreeKeyManagerItem[] {
        if (this.isExpanded) {
            return this.children;
        }
        return [];
    }

    getLabel(): string {
        return this.option.label || '';
    }

    getParent(): TreeKeyManagerItem | null {
        return this.parent;
    }
}

@Component({
    selector: 'lib-tree-select',
    standalone: true,
    template: `
        <span
            #trigger
            role="combobox"
            [attr.aria-expanded]="isOpen()"
            [attr.aria-haspopup]="getAriaRole()"
            [attr.aria-controls]="overlayId"
            [attr.aria-activedescendant]="activeDescendant()"
            [attr.aria-disabled]="disabled"
            [attr.aria-required]="required"
            [attr.aria-invalid]="errorState"
            [tabindex]="disabled ? -1 : 0"
            (click)="onTriggerClick($event)"
            (keydown)="onTriggerKeydown($event)"
            class="lib-tree-select-value">
            {{ displayValue() || placeholder }}
        </span>
    `,
    styleUrls: ['./lib-tree-select.component.scss'],
    providers: [
        {
            provide: NG_VALUE_ACCESSOR,
            useExisting: LibTreeSelectComponent,
            multi: true,
        },
        {
            provide: MatFormFieldControl,
            useExisting: LibTreeSelectComponent,
        },
    ],
    host: {
        '[attr.aria-describedby]': 'describedBy',
        '[class.lib-tree-select-floating]': 'shouldLabelFloat',
        '[class.lib-tree-select-disabled]': 'disabled',
        '[class.lib-tree-select-invalid]': 'errorState',
        '[class.lib-tree-select-focused]': 'focused',
    },
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LibTreeSelectComponent<T = any> extends LibSelectBase<
    T,
    TreeSelectOption<T>
> {
    override readonly controlType = 'lib-tree-select';

    private cdr = inject(ChangeDetectorRef);
    private ngZone = inject(NgZone);

    // Tree-specific config
    treeConfig = input<TreeSelectConfig>({
        allowParentSelection: false,
        autoExpand: false,
        showCheckboxes: false,
    });

    // Expansion state stored in signal for zoneless change detection
    private expandedNodes = signal<Set<string>>(new Set());

    // Flatten tree for easier lookups
    private flatOptions = computed(() => this.flattenTree(this.options()));
    private panelRef?: ComponentRef<LibTreeSelectPanelComponent<T>>;
    private treeKeyManager?: TreeKeyManager<TreeSelectItemWrapper<T>>;
    private treeItems: TreeSelectItemWrapper<T>[] = [];
    private keyManagerSubscription?: { unsubscribe: () => void };

    protected override getDisplayValue(value: T | null): string {
        if (value == null) return '';
        const option = this.flatOptions().find(opt => opt.value === value);
        return option?.label ?? '';
    }

    protected override createOverlayContent(): void {
        if (!this.overlayRef) return;

        const portal = new ComponentPortal(LibTreeSelectPanelComponent);
        this.panelRef = this.overlayRef.attach(portal);

        // Initialize expansion state
        if (this.treeConfig().autoExpand) {
            this.expandAll(this.options());
        } else {
            // Collapse all by default
            this.collapseAll(this.options());
            // Expand only the path to the selected item if there is one
            if (this.value !== null) {
                this.expandToValue(this.options(), this.value);
            }
        }

        // Flatten the tree to set levels
        this.flattenTree(this.options());

        this.panelRef.setInput('options', this.options());
        this.panelRef.setInput('value', this.value);
        this.panelRef.setInput('overlayId', this.overlayId);
        this.panelRef.setInput('config', this.treeConfig());
        this.panelRef.setInput('activeDescendantId', this.activeDescendant());
        this.panelRef.setInput('isExpandedFn', (opt: TreeSelectOption<T>) =>
            this.isNodeExpanded(opt),
        );

        this.panelRef.instance.selectionChange.subscribe(
            (option: TreeSelectOption<T>) => {
                this.handleSelection(option);
            },
        );

        this.panelRef.instance.expansionToggle.subscribe(
            (option: TreeSelectOption<T>) => {
                this.toggleExpansion(option);
            },
        );

        // Build tree items with parent-child relationships
        this.treeItems = this.buildTreeItems(this.options());

        // Initialize TreeKeyManager with visible items
        this.setupTreeKeyManager();
    }

    protected override getAriaRole(): 'tree' {
        return 'tree';
    }

    protected handleSelection(option: TreeSelectOption<T>): void {
        if (option.disabled) return;

        // Check if this option is selectable
        const isSelectable = this.isOptionSelectable(option);

        if (isSelectable) {
            this.selectValue(option.value);
        }
    }

    /**
     * Determines if an option is selectable based on configuration
     */
    isOptionSelectable(option: TreeSelectOption<T>): boolean {
        const hasChildren = option.children && option.children.length > 0;

        if (!hasChildren) {
            // Leaf nodes are always selectable
            return true;
        }

        // For parent nodes, check per-item override first, then global config
        if (option.parentSelectable !== undefined) {
            return option.parentSelectable;
        }

        return this.treeConfig().allowParentSelection ?? false;
    }

    /**
     * Flatten tree structure for easier value lookups and set levels
     */
    private flattenTree(
        options: TreeSelectOption<T>[],
        level = 0,
    ): TreeSelectOption<T>[] {
        const result: TreeSelectOption<T>[] = [];

        for (const option of options) {
            // Set the level on the original option object
            option.level = level;
            result.push(option);

            if (option.children && option.children.length > 0) {
                result.push(...this.flattenTree(option.children, level + 1));
            }
        }

        return result;
    }

    /**
     * Build tree item wrappers with parent-child relationships for TreeKeyManager
     * Returns a flat array of ALL items (parents and children) with relationships set up
     */
    private buildTreeItems(
        options: TreeSelectOption<T>[],
    ): TreeSelectItemWrapper<T>[] {
        const allItems: TreeSelectItemWrapper<T>[] = [];

        // First pass: create all wrappers
        const createWrappers = (opts: TreeSelectOption<T>[]): void => {
            for (const option of opts) {
                const item = new TreeSelectItemWrapper(
                    option,
                    this.cdr,
                    opt => this.handleExpand(opt),
                    opt => this.handleCollapse(opt),
                    opt => this.isNodeExpanded(opt),
                );
                allItems.push(item);

                if (option.children && option.children.length > 0) {
                    createWrappers(option.children);
                }
            }
        };

        createWrappers(options);

        // Second pass: set up parent-child relationships
        allItems.forEach(item => {
            const parent = allItems.find(i =>
                i.option.children?.some(c => c.id === item.option.id),
            );
            if (parent) {
                item.parent = parent;
                parent.children.push(item);
            }
        });

        return allItems;
    }

    /**
     * Get all currently visible tree items (respecting expansion state)
     * Returns a flat array in tree order for TreeKeyManager navigation
     */
    private getVisibleTreeItems(): TreeSelectItemWrapper<T>[] {
        const visible: TreeSelectItemWrapper<T>[] = [];

        const traverse = (items: TreeSelectItemWrapper<T>[]): void => {
            for (const item of items) {
                visible.push(item);
                // Only include children if this item is expanded
                if (item.isExpanded && item.children.length > 0) {
                    traverse(item.children);
                }
            }
        };

        // Start with root-level items
        const rootItems = this.treeItems.filter(item => !item.parent);
        traverse(rootItems);

        return visible;
    }

    /**
     * Setup or rebuild TreeKeyManager with current visible items
     */
    private setupTreeKeyManager(): void {
        // Clean up existing subscription
        this.keyManagerSubscription?.unsubscribe();

        // Get currently visible items (respecting expansion state)
        const visibleItems = this.getVisibleTreeItems();

        if (visibleItems.length === 0) return;

        // Remember current active item if there is one
        const previousActiveItem = this.treeKeyManager?.getActiveItem() as
            | TreeSelectItemWrapper<T>
            | null;

        // Destroy old manager
        this.treeKeyManager?.destroy();

        // Create new TreeKeyManager with visible items
        this.treeKeyManager = new TreeKeyManager(visibleItems, {
            horizontalOrientation: 'ltr',
            skipPredicate: item =>
                (item as unknown as TreeSelectItemWrapper<T>).isDisabled,
            typeAheadDebounceInterval: 200,
            trackBy: item =>
                (item as unknown as TreeSelectItemWrapper<T>).option.id,
        });

        // Subscribe to changes
        this.keyManagerSubscription = this.treeKeyManager.change.subscribe(
            () => {
                const activeItem =
                    this.treeKeyManager?.getActiveItem() as TreeSelectItemWrapper<T> | null;
                if (activeItem) {
                    this.activeDescendant.set(activeItem.option.id);
                    this.panelRef?.setInput(
                        'activeDescendantId',
                        activeItem.option.id,
                    );
                    this.scrollToOption(activeItem.option.id);
                }
            },
        );

        // Restore or set initial focus
        if (previousActiveItem) {
            // Try to restore focus to the same item
            const index = visibleItems.findIndex(
                item => item === previousActiveItem,
            );
            if (index !== -1) {
                this.treeKeyManager.focusItem(index, {
                    emitChangeEvent: false,
                });
                this.activeDescendant.set(previousActiveItem.option.id);
                this.panelRef?.setInput(
                    'activeDescendantId',
                    previousActiveItem.option.id,
                );
                return;
            }
        }

        // Set initial focus to selected item or first item
        let itemIndexToFocus = 0;

        if (this.value !== null) {
            const selectedIndex = visibleItems.findIndex(
                item => item.option.value === this.value,
            );
            if (selectedIndex !== -1) {
                itemIndexToFocus = selectedIndex;
            }
        }

        this.treeKeyManager.focusItem(itemIndexToFocus, {
            emitChangeEvent: false,
        });
        this.activeDescendant.set(visibleItems[itemIndexToFocus].option.id);
        this.panelRef?.setInput(
            'activeDescendantId',
            visibleItems[itemIndexToFocus].option.id,
        );
    }

    /**
     * Check if a node is expanded using signal-based state
     */
    private isNodeExpanded(option: TreeSelectOption<T>): boolean {
        return this.expandedNodes().has(option.id);
    }

    /**
     * Toggle expansion state (for mouse clicks)
     */
    private toggleExpansion(option: TreeSelectOption<T>): void {
        if (this.isNodeExpanded(option)) {
            this.handleCollapse(option);
        } else {
            this.handleExpand(option);
        }
    }

    /**
     * Handle expanding a tree node
     */
    private handleExpand(option: TreeSelectOption<T>): void {
        const expanded = new Set(this.expandedNodes());
        expanded.add(option.id);
        this.expandedNodes.set(expanded);

        // Rebuild TreeKeyManager after view updates
        // Signal change triggers change detection automatically in zoneless Angular
        setTimeout(() => {
            this.setupTreeKeyManager();
        }, 0);
    }

    /**
     * Handle collapsing a tree node
     */
    private handleCollapse(option: TreeSelectOption<T>): void {
        const expanded = new Set(this.expandedNodes());
        expanded.delete(option.id);
        this.expandedNodes.set(expanded);

        // Rebuild TreeKeyManager after view updates
        // Signal change triggers change detection automatically in zoneless Angular
        setTimeout(() => {
            this.setupTreeKeyManager();
        }, 0);
    }

    /**
     * Expand all nodes in the tree
     */
    private expandAll(options: TreeSelectOption<T>[]): void {
        const expanded = new Set(this.expandedNodes());
        const addAll = (opts: TreeSelectOption<T>[]): void => {
            for (const option of opts) {
                if (option.children && option.children.length > 0) {
                    expanded.add(option.id);
                    addAll(option.children);
                }
            }
        };
        addAll(options);
        this.expandedNodes.set(expanded);
    }

    /**
     * Collapse all nodes in the tree
     */
    private collapseAll(options: TreeSelectOption<T>[]): void {
        this.expandedNodes.set(new Set());
    }

    /**
     * Expand the tree path to show a specific value
     */
    private expandToValue(options: TreeSelectOption<T>[], value: T): boolean {
        const expanded = new Set(this.expandedNodes());

        const findAndExpand = (opts: TreeSelectOption<T>[]): boolean => {
            for (const option of opts) {
                if (option.value === value) {
                    return true;
                }
                if (option.children && option.children.length > 0) {
                    if (findAndExpand(option.children)) {
                        expanded.add(option.id);
                        return true;
                    }
                }
            }
            return false;
        };

        const found = findAndExpand(options);
        if (found) {
            this.expandedNodes.set(expanded);
        }
        return found;
    }

    override close(): void {
        // Clean up subscriptions
        this.keyManagerSubscription?.unsubscribe();
        this.keyManagerSubscription = undefined;

        // Destroy TreeKeyManager
        this.treeKeyManager?.destroy();
        this.treeKeyManager = undefined;

        // Call parent close
        super.close();
    }

    onTriggerClick(event: MouseEvent): void {
        event.stopPropagation();
        if (!this.disabled) {
            this.toggle();
        }
    }

    onTriggerKeydown(event: KeyboardEvent): void {
        const key = event.key;

        // Open on Arrow Down/Up if closed
        if (!this.isOpen() && (key === 'ArrowDown' || key === 'ArrowUp')) {
            event.preventDefault();
            this.open();
            return;
        }

        // Open on Enter/Space if closed
        if (!this.isOpen() && (key === 'Enter' || key === ' ')) {
            event.preventDefault();
            this.open();
            return;
        }

        // Close on Escape
        if (this.isOpen() && key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            this.close();
            return;
        }

        // Handle selection on Enter/Space when open
        if (this.isOpen() && (key === 'Enter' || key === ' ')) {
            event.preventDefault();
            const activeItem =
                this.treeKeyManager?.getActiveItem() as TreeSelectItemWrapper<T> | null;
            if (activeItem) {
                this.handleSelection(activeItem.option);
            }
            return;
        }

        // Handle expand/collapse manually to avoid ExpressionChangedAfterItHasBeenCheckedError
        // We intercept ArrowLeft/ArrowRight before TreeKeyManager to control expansion timing
        if (this.isOpen() && this.treeKeyManager) {
            const activeItem =
                this.treeKeyManager.getActiveItem() as TreeSelectItemWrapper<T> | null;

            if (key === 'ArrowRight' && activeItem) {
                event.preventDefault();
                if (activeItem.isExpandable && !activeItem.isExpanded) {
                    // Expand the node
                    this.handleExpand(activeItem.option);
                } else if (activeItem.isExpandable && activeItem.isExpanded && activeItem.children.length > 0) {
                    // Already expanded, move to first child
                    // TreeKeyManager will handle this after rebuild
                    setTimeout(() => {
                        this.treeKeyManager?.onKeydown(event);
                    }, 50);
                }
                return;
            }

            if (key === 'ArrowLeft' && activeItem) {
                event.preventDefault();
                if (activeItem.isExpandable && activeItem.isExpanded) {
                    // Collapse the node
                    this.handleCollapse(activeItem.option);
                } else if (activeItem.parent) {
                    // No children or already collapsed, move to parent
                    // TreeKeyManager will handle this after rebuild
                    setTimeout(() => {
                        this.treeKeyManager?.onKeydown(event);
                    }, 50);
                }
                return;
            }

            // Forward other keyboard events to TreeKeyManager
            // TreeKeyManager handles: ArrowUp, ArrowDown, Home, End, and typeahead
            this.treeKeyManager.onKeydown(event);
        }
    }

    private scrollToOption(optionId: string): void {
        if (!this.overlayRef) return;

        setTimeout(() => {
            const optionElement = this.overlayRef?.overlayElement.querySelector(
                `#${optionId}`,
            );
            if (optionElement) {
                optionElement.scrollIntoView({
                    block: 'nearest',
                    behavior: 'smooth',
                });
            }
        }, 0);
    }
}
