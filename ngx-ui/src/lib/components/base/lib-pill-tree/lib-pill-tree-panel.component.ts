import { Tree, TreeItem, TreeItemGroup } from '@angular/aria/tree';
import { LibFormFieldComponent, LibInputDirective, LibPrefixDirective } from '../lib-form-field';
import { NgTemplateOutlet } from '@angular/common';
import {
    afterRenderEffect,
    ChangeDetectionStrategy,
    ChangeDetectorRef,
    Component,
    computed,
    DestroyRef,
    ElementRef,
    inject,
    input,
    model,
    output,
    signal,
    viewChild,
    ViewEncapsulation,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LibIconComponent } from '../lib-icon/lib-icon.component';
import { LibCheckboxComponent } from '../lib-checkbox/lib-checkbox.component';
import { _IdGenerator } from '@angular/cdk/a11y';
import { TranslateModule } from '@ngx-translate/core';
import type { PillTreeNode, PillTreeChangeEvent } from './lib-pill-tree.types';

/**
 * Internal node type with mutable expanded state
 */
interface InternalTreeNode extends PillTreeNode {
    expanded: boolean;
    children?: InternalTreeNode[];
}

/**
 * Headless hierarchical tree select component using Angular Aria Tree primitives.
 *
 * This component only renders the popup/panel portion. The trigger button should be
 * provided externally and connected via content projection or template reference.
 * This allows the trigger to be directly focusable by the grid.
 *
 * Supports both multi-select (checkboxes, cascading) and single-select (check marks) modes.
 *
 * Usage (multi-select - default):
 * ```html
 * <button libPillTreeTrigger [tree]="treePanel">{{ treePanel.displayValue() }}</button>
 * <lib-pill-tree-panel #treePanel [options]="options" />
 * ```
 *
 * Usage (single-select):
 * ```html
 * <lib-pill-tree-panel
 *   #treePanel
 *   [options]="categoryOptions"
 *   [multi]="false"
 *   [leafOnlySelection]="true"
 *   [(singleValue)]="selectedCategory" />
 * ```
 */
@Component({
    selector: 'lib-pill-tree-panel',
    standalone: true,
    imports: [
        LibFormFieldComponent,
        LibInputDirective,
        LibPrefixDirective,
        FormsModule,
        NgTemplateOutlet,
        Tree,
        TreeItem,
        TreeItemGroup,
        LibIconComponent,
        LibCheckboxComponent,
        TranslateModule,
    ],
    host: {
        class: 'lib-pill-tree-panel-host',
        '[style.position]': '"absolute"',
        '[style.top]': '"100%"',
        '[style.left]': '"0"',
        '[style.zIndex]': '"1000"',
        '[style.width]': '"0"',
        '[style.height]': '"0"',
        '[style.overflow]': '"visible"',
    },
    templateUrl: './lib-pill-tree-panel.component.html',
    styleUrls: ['./lib-pill-tree-panel.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
})
export class LibPillTreePanelComponent {
    /** The options available for selection (hierarchical structure) */
    options = input<PillTreeNode[]>([]);

    /** Currently selected values (multi-select mode) */
    value = model<string[]>([]);

    /** Currently selected value (single-select mode) */
    singleValue = model<string | null>(null);

    /** Whether to allow multiple selections (default: true for backwards compatibility) */
    multi = input<boolean>(true);

    /** Whether only leaf nodes (without children) can be selected (useful in single-select) */
    leafOnlySelection = input<boolean>(false);

    /** Icon displayed on the trigger button */
    icon = input<string>('filter_list');

    /** Label shown when no selection */
    label = input<string>('Select');

    /** Whether to show the search input */
    searchable = input<boolean>(true);

    /** Placeholder for the search input */
    searchPlaceholder = input<string>('Search...');

    /** Whether the component is disabled */
    disabled = input<boolean>(false);

    /** External trigger element for overlay positioning */
    triggerElement = input<HTMLElement>();

    // Note: valueChange is automatically created by the `value = model<string[]>()` declaration
    // Do NOT declare a separate `valueChange = output<string[]>()` as it shadows the model's output

    // Note: singleValueChange is automatically created by the `singleValue = model<string | null>()` declaration
    // Do NOT declare a separate output as it shadows the model's output

    /** Emitted with detailed change info */
    selectionChange = output<PillTreeChangeEvent>();

    /** Reference to the tree */
    treeRef = viewChild<Tree<string>>(Tree);

    /** Reference to the search input */
    searchInputEl = viewChild<ElementRef<HTMLInputElement>>('searchInput');

    /** Unique ID generator */
    private idGenerator = inject(_IdGenerator);

    /** Unique ID for the tree (for aria-controls) */
    treeId = this.idGenerator.getId('lib-pill-tree-');

    /** Element ref for outside click detection */
    private elementRef = inject(ElementRef);

    /** Destroy ref for cleanup */
    private destroyRef = inject(DestroyRef);

    /** Change detector ref for manual change detection */
    private cdr = inject(ChangeDetectorRef);

    /** Whether the popup is open */
    isOpen = signal(false);

    /** Search query for filtering */
    protected searchQuery = signal<string>('');

    /** Internal mutable tree nodes */
    protected treeNodes = signal<InternalTreeNode[]>([]);

    /** Cleanup function for document listeners */
    private cleanupListeners: (() => void) | null = null;

    /** Filtered tree nodes based on search query */
    protected filteredNodes = computed(() => {
        const query = this.searchQuery().toLowerCase().trim();
        const nodes = this.treeNodes();
        if (!query) return nodes;
        return this.filterNodesRecursive(nodes, query);
    });

    /** Computed display value showing selection summary (only counts leaf nodes) */
    displayValue = computed(() => {
        // Single-select mode
        if (!this.multi()) {
            const val = this.singleValue();
            if (!val) return this.label();
            const option = this.findOption(val);
            return option?.label ?? this.label();
        }

        // Multi-select mode
        const values = this.value();
        // Filter to only leaf nodes (nodes without children)
        const leafValues = values.filter(v => {
            const node = this.findOption(v);
            return node && !node.children?.length;
        });
        if (leafValues.length === 0) return this.label();
        if (leafValues.length === 1) {
            const option = this.findOption(leafValues[0]);
            return option?.label ?? this.label();
        }
        return `${this.label()}: ${leafValues.length} selected`;
    });

    /** Check if a value is selected (works for both modes) */
    protected isSelected(value: string): boolean {
        if (this.multi()) {
            return this.value().includes(value);
        }
        return this.singleValue() === value;
    }

    /** Internal signal for tree selection (bridges single/multi mode) */
    protected treeValues = signal<string[]>([]);

    /** Computed display icon from first selected option or default icon */
    displayIcon = computed(() => {
        // Single-select mode
        if (!this.multi()) {
            const val = this.singleValue();
            if (!val) return '';
            const option = this.findOption(val);
            if (option?.children?.length) {
                return option.icon ?? '';
            }
            const parent = this.findParentOption(val);
            return parent?.icon ?? '';
        }

        // Multi-select mode
        const values = this.value();
        if (values.length === 0) return '';
        const option = this.findOption(values[0]);
        if (option?.children?.length) {
            return option.icon ?? '';
        }
        const parent = this.findParentOption(values[0]);
        return parent?.icon ?? '';
    });

    /** Track the last toggled value for cascading */
    private lastValueSnapshot: string[] = [];

    constructor() {
        // Initialize internal nodes from options input
        afterRenderEffect(() => {
            const options = this.options();
            this.treeNodes.set(this.createInternalNodes(options));
        });

        // Initialize treeValues from singleValue in single-select mode
        afterRenderEffect(() => {
            if (!this.multi()) {
                const val = this.singleValue();
                this.treeValues.set(val ? [val] : []);
            }
        });

        // Watch treeValues changes in single-select mode
        afterRenderEffect(() => {
            if (!this.multi()) {
                const values = this.treeValues();
                const newValue = values.length > 0 ? values[0] : null;
                const currentValue = this.singleValue();

                // If leafOnlySelection is enabled, reject parent node selections
                if (newValue && this.leafOnlySelection() && this.isParentNode(newValue)) {
                    // Reset to previous value - parent nodes can't be selected
                    this.treeValues.set(currentValue ? [currentValue] : []);
                    return;
                }

                if (newValue !== currentValue) {
                    this.singleValue.set(newValue);
                    // singleValueChange is automatically emitted by the model signal
                    // Auto-close panel in single-select mode after selection
                    if (newValue !== null && this.isOpen()) {
                        this.closePopup();
                    }
                }
            }
        });

        // Watch for value changes and apply cascading selection (multi-select only)
        afterRenderEffect(() => {
            // Skip cascading in single-select mode
            if (!this.multi()) return;

            const currentValues = this.value();
            const previousValues = this.lastValueSnapshot;

            // Find what was added or removed
            const added = currentValues.filter(v => !previousValues.includes(v));
            const removed = previousValues.filter(v => !currentValues.includes(v));

            // Apply cascading for newly added values
            if (added.length > 0) {
                const newValues = new Set(currentValues);
                let changed = false;

                for (const addedValue of added) {
                    const node = this.findNodeByValue(addedValue);
                    if (node?.children?.length) {
                        // Parent was selected - select all descendants
                        for (const childValue of this.getAllDescendantValues(node)) {
                            if (!newValues.has(childValue)) {
                                newValues.add(childValue);
                                changed = true;
                            }
                        }
                    }
                }

                if (changed) {
                    // Update without triggering another cascade
                    this.lastValueSnapshot = Array.from(newValues);
                    this.value.set(Array.from(newValues));
                    return;
                }
            }

            // Apply cascading for removed values
            if (removed.length > 0) {
                const newValues = new Set(currentValues);
                let changed = false;

                for (const removedValue of removed) {
                    const node = this.findNodeByValue(removedValue);
                    if (node?.children?.length) {
                        // Parent was deselected - deselect all descendants
                        for (const childValue of this.getAllDescendantValues(node)) {
                            if (newValues.has(childValue)) {
                                newValues.delete(childValue);
                                changed = true;
                            }
                        }
                    }
                }

                if (changed) {
                    // Update without triggering another cascade
                    this.lastValueSnapshot = Array.from(newValues);
                    this.value.set(Array.from(newValues));
                    return;
                }
            }

            // Update snapshot
            this.lastValueSnapshot = [...currentValues];
        });

        // Focus management when popup opens/closes
        afterRenderEffect(() => {
            const open = this.isOpen();
            if (open) {
                // Focus search input or tree when popup opens
                setTimeout(() => {
                    if (this.searchable()) {
                        this.searchInputEl()?.nativeElement.focus();
                    } else {
                        this.treeRef()?.element.focus();
                    }
                }, 50);
                this.setupKeyboardHandlers();
            } else {
                this.cleanupKeyboardHandlers();
            }
        });

        // Cleanup on destroy
        this.destroyRef.onDestroy(() => {
            this.cleanupKeyboardHandlers();
        });
    }

    /** Check if a value corresponds to a parent node (has children) */
    private isParentNode(value: string): boolean {
        const node = this.findNodeByValue(value);
        return !!(node?.children && node.children.length > 0);
    }

    /** Handle tree values change - routes to appropriate signal based on mode */
    protected onTreeValuesChange(values: string[]): void {
        if (this.multi()) {
            // Multi-select mode - update value directly
            this.value.set(values);
        } else {
            // Single-select mode - update treeValues which triggers effects
            this.treeValues.set(values);
        }
    }

    /** Toggle the popup open/closed */
    togglePopup(): void {
        if (this.disabled()) return;
        this.isOpen.update(v => !v);
    }

    /** Open the popup */
    openPopup(): void {
        if (this.disabled()) return;
        this.isOpen.set(true);
    }

    /** Close the popup and optionally return focus to trigger */
    closePopup(returnFocus = true): void {
        this.isOpen.set(false);
        this.searchQuery.set('');
        if (returnFocus) {
            setTimeout(() => this.triggerElement()?.focus(), 0);
        }
    }

    /** Setup keyboard, click, and focusout handlers for the popup */
    private setupKeyboardHandlers(): void {
        const keyHandler = (event: KeyboardEvent) => {
            if (!this.isOpen()) return;

            // Escape always closes
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                this.closePopup();
                return;
            }

            const target = event.target as HTMLElement;
            const isInSearch = target.closest('.search-header') !== null;

            // Shift+Tab from search closes and lets browser handle navigation
            if (event.key === 'Tab' && event.shiftKey && isInSearch) {
                this.isOpen.set(false);
                this.searchQuery.set('');
                return;
            }

            // Left/Right from search input: close and navigate to adjacent grid pill
            if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && isInSearch) {
                event.preventDefault();
                event.stopPropagation();
                this.isOpen.set(false);
                this.searchQuery.set('');

                // Re-dispatch arrow key on trigger so grid handles navigation
                const trigger = this.triggerElement();
                if (trigger) {
                    trigger.focus();
                    trigger.dispatchEvent(
                        new KeyboardEvent('keydown', {
                            key: event.key,
                            code: event.code,
                            bubbles: true,
                            cancelable: true,
                        }),
                    );
                }
                return;
            }

            // Up/Down from search focuses the tree without scrolling (item is already in view)
            if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && isInSearch) {
                event.preventDefault();
                event.stopPropagation();
                const treeEl = this.treeRef()?.element;
                const scrollContainer = treeEl?.closest('.tree-body') as HTMLElement | null;
                // Reset scroll after focus to counteract any automatic scroll-into-view
                treeEl?.focus({ preventScroll: true });
                requestAnimationFrame(() => {
                    if (scrollContainer) scrollContainer.scrollTop = 0;
                });
                return;
            }

            // Enter in search focuses tree
            if (event.key === 'Enter' && isInSearch) {
                event.preventDefault();
                this.treeRef()?.element.focus();
                return;
            }

            // Enter on parent nodes toggles expand/collapse
            if (event.key === 'Enter') {
                const treeEl = this.treeRef()?.element;
                if (!treeEl) return;

                const activeItemEl: HTMLElement | null =
                    treeEl.querySelector('[data-active="true"]');
                if (!activeItemEl) return;

                const nodeValue = activeItemEl.getAttribute('data-value');
                if (!nodeValue) return;

                const node = this.findNodeByValue(nodeValue);
                if (!node || node.disabled) return;

                if (node.children?.length) {
                    event.preventDefault();
                    event.stopImmediatePropagation();
                    setTimeout(() => {
                        node.expanded = !node.expanded;
                        this.cdr.detectChanges();
                    }, 0);
                    return;
                }
            }

            // Scroll active item into view during tree navigation (not from search)
            const isInTree = (event.target as HTMLElement).closest('.tree-list') !== null;
            if (
                isInTree &&
                ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(
                    event.key,
                )
            ) {
                requestAnimationFrame(() => {
                    this.treeRef()?.scrollActiveItemIntoView({ block: 'nearest' });
                });
            }
        };

        const clickHandler = (event: MouseEvent) => {
            const target = event.target as HTMLElement;
            const triggerEl = this.triggerElement();
            const hostEl = this.elementRef.nativeElement;
            // Check if click is inside this component's popup or trigger
            if (!hostEl.contains(target) && !triggerEl?.contains(target)) {
                // Don't return focus to trigger - let browser handle focus naturally
                this.closePopup(false);
            }
        };

        // Close when focus leaves the panel entirely
        const focusoutHandler = (event: FocusEvent) => {
            if (!this.isOpen()) return;

            const relatedTarget = event.relatedTarget as HTMLElement | null;
            const hostEl = this.elementRef.nativeElement;
            const triggerEl = this.triggerElement();

            // Close if focus moves outside panel and trigger
            if (
                !relatedTarget ||
                (!hostEl.contains(relatedTarget) && !triggerEl?.contains(relatedTarget))
            ) {
                setTimeout(() => {
                    if (
                        !hostEl.contains(document.activeElement) &&
                        !triggerEl?.contains(document.activeElement)
                    ) {
                        this.closePopup(false);
                    }
                }, 0);
            }
        };

        document.addEventListener('keydown', keyHandler, true);
        document.addEventListener('click', clickHandler, true);
        this.elementRef.nativeElement.addEventListener('focusout', focusoutHandler);
        this.cleanupListeners = () => {
            document.removeEventListener('keydown', keyHandler, true);
            document.removeEventListener('click', clickHandler, true);
            this.elementRef.nativeElement.removeEventListener('focusout', focusoutHandler);
        };
    }

    /** Cleanup keyboard handlers */
    private cleanupKeyboardHandlers(): void {
        this.cleanupListeners?.();
        this.cleanupListeners = null;
    }

    /** Create internal nodes with mutable expanded state */
    private createInternalNodes(options: PillTreeNode[]): InternalTreeNode[] {
        return options.map(opt => ({
            ...opt,
            expanded: opt.expanded ?? false,
            children: opt.children ? this.createInternalNodes(opt.children) : undefined,
        }));
    }

    /** Filter nodes recursively */
    private filterNodesRecursive(nodes: InternalTreeNode[], query: string): InternalTreeNode[] {
        const filtered: InternalTreeNode[] = [];

        for (const node of nodes) {
            const matchesQuery = node.label.toLowerCase().includes(query);
            const filteredChildren = node.children
                ? this.filterNodesRecursive(node.children, query)
                : undefined;

            if (matchesQuery || (filteredChildren && filteredChildren.length > 0)) {
                if (filteredChildren && filteredChildren.length > 0) {
                    filtered.push({
                        ...node,
                        expanded: true,
                        children: filteredChildren,
                    });
                } else {
                    filtered.push(node);
                }
            }
        }

        return filtered;
    }

    /** Find node by value in the tree */
    private findNodeByValue(value: string): InternalTreeNode | undefined {
        const find = (nodes: InternalTreeNode[]): InternalTreeNode | undefined => {
            for (const node of nodes) {
                if (node.value === value) return node;
                if (node.children) {
                    const found = find(node.children);
                    if (found) return found;
                }
            }
            return undefined;
        };
        return find(this.treeNodes());
    }

    /** Check if a parent node is in indeterminate state */
    protected isIndeterminate(node: InternalTreeNode): boolean {
        if (!node.children?.length) return false;

        const selected = this.value();
        const childValues = this.getAllDescendantValues(node);
        const selectedChildren = childValues.filter(v => selected.includes(v));

        return selectedChildren.length > 0 && selectedChildren.length < childValues.length;
    }

    /** Get all descendant values of a node */
    private getAllDescendantValues(node: InternalTreeNode): string[] {
        const values: string[] = [];
        if (node.children) {
            for (const child of node.children) {
                values.push(child.value);
                values.push(...this.getAllDescendantValues(child));
            }
        }
        return values;
    }

    /** Clear all selections */
    clearSelection(event?: Event): void {
        event?.stopPropagation();
        event?.preventDefault();
        this.value.set([]);
        // valueChange is automatically emitted by the model signal
        this.selectionChange.emit({ value: [] });
    }

    /** Clear selection and close popup (for external use) */
    clearAndClose(event: Event): void {
        event.stopPropagation();
        event.preventDefault();
        this.value.set([]);
        // valueChange is automatically emitted by the model signal
        this.selectionChange.emit({ value: [] });
        this.closePopup();
    }

    /** Find an option by value recursively */
    private findOption(value: string): PillTreeNode | undefined {
        const find = (options: PillTreeNode[]): PillTreeNode | undefined => {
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

    /** Find the parent option of a child value */
    private findParentOption(childValue: string): PillTreeNode | undefined {
        const find = (options: PillTreeNode[]): PillTreeNode | undefined => {
            for (const option of options) {
                if (option.children?.some(child => child.value === childValue)) {
                    return option;
                }
                if (option.children) {
                    const found = find(option.children);
                    if (found) return found;
                }
            }
            return undefined;
        };
        return find(this.options());
    }
}
