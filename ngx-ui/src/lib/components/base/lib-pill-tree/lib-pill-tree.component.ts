import { Tree, TreeItem, TreeItemGroup } from '@angular/aria/tree';
import { CdkConnectedOverlay } from '@angular/cdk/overlay';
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
import { MatIconModule } from '@angular/material/icon';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { _IdGenerator } from '@angular/cdk/a11y';

/**
 * Tree node structure for hierarchical options
 */
export interface PillTreeNode {
    value: string;
    label: string;
    icon?: string;
    disabled?: boolean;
    expanded?: boolean;
    children?: PillTreeNode[];
}

/**
 * Change event emitted when selection changes
 */
export interface PillTreeChangeEvent {
    value: string[];
    toggledOption?: PillTreeNode;
}

/**
 * Internal node type with mutable expanded state
 */
interface InternalTreeNode extends PillTreeNode {
    expanded: boolean;
    children?: InternalTreeNode[];
}

/**
 * Hierarchical tree select component using Angular Aria Tree primitives.
 *
 * This component uses a simple button + CDK overlay pattern for the dropdown,
 * combined with Angular Aria's Tree directives for accessible keyboard navigation.
 *
 * Features:
 * - Full keyboard navigation via Angular Aria Tree (arrow keys, Home, End, typeahead)
 * - Expansion/collapse via arrow left/right keys (handled by Tree)
 * - Space/Enter: toggles selection (with cascading for parent nodes)
 * - Escape: closes the popup
 * - Search filtering for options
 * - Multi-select with checkboxes and cascading selection
 * - Proper ARIA attributes for accessibility
 */
@Component({
    selector: 'lib-pill-tree',
    standalone: true,
    imports: [
        FormsModule,
        NgTemplateOutlet,
        Tree,
        TreeItem,
        TreeItemGroup,
        CdkConnectedOverlay,
        MatIconModule,
        MatCheckboxModule,
        MatFormFieldModule,
        MatInputModule,
    ],
    host: {
        class: 'lib-pill-tree-host',
    },
    templateUrl: './lib-pill-tree.component.html',
    styleUrls: ['./lib-pill-tree.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
})
export class LibPillTreeComponent {
    /** The options available for selection (hierarchical structure) */
    options = input<PillTreeNode[]>([]);

    /** Currently selected values */
    value = model<string[]>([]);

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

    /** Emitted when selection changes */
    valueChange = output<string[]>();

    /** Emitted with detailed change info */
    selectionChange = output<PillTreeChangeEvent>();

    /** Reference to the trigger button */
    triggerButton = viewChild<ElementRef<HTMLButtonElement>>('triggerButton');

    /** Reference to the tree */
    tree = viewChild<Tree<string>>(Tree);

    /** Reference to the search input */
    searchInputEl = viewChild<ElementRef<HTMLInputElement>>('searchInput');

    /** Unique ID generator */
    private idGenerator = inject(_IdGenerator);

    /** Unique ID for the tree (for aria-controls) */
    protected treeId = this.idGenerator.getId('lib-pill-tree-');

    /** Element ref for outside click detection */
    private elementRef = inject(ElementRef);

    /** Destroy ref for cleanup */
    private destroyRef = inject(DestroyRef);

    /** Change detector ref for manual change detection */
    private cdr = inject(ChangeDetectorRef);

    /** Whether the popup is open */
    protected isOpen = signal(false);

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

    /** Computed display icon from first selected option or default icon */
    displayIcon = computed(() => {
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

        // Watch for value changes and apply cascading selection
        afterRenderEffect(() => {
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
                        this.tree()?.element.focus();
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

    /** Toggle the popup open/closed */
    protected togglePopup(): void {
        if (this.disabled()) return;
        this.isOpen.update(v => !v);
    }

    /** Open the popup */
    protected openPopup(): void {
        if (this.disabled()) return;
        this.isOpen.set(true);
    }

    /** Close the popup */
    protected closePopup(): void {
        this.isOpen.set(false);
        this.searchQuery.set('');
        // Return focus to trigger button
        setTimeout(() => this.triggerButton()?.nativeElement.focus(), 0);
    }

    /** Setup keyboard, click, and focusout handlers for the popup */
    private setupKeyboardHandlers(): void {
        const keyHandler = (event: KeyboardEvent) => {
            // Only handle events when popup is open
            if (!this.isOpen()) return;

            // Escape closes the popup
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                this.closePopup();
                return;
            }

            const target = event.target as HTMLElement;
            // Check if target is inside search header (handles mat-form-field wrapper)
            const isInSearch = target.closest('.search-header') !== null;

            // Shift+Tab from search input closes popup and lets focus move naturally
            if (event.key === 'Tab' && event.shiftKey && isInSearch) {
                this.isOpen.set(false);
                this.searchQuery.set('');
                // Don't prevent default - let browser handle the tab navigation
                return;
            }

            // Arrow keys from search input should focus tree
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                if (isInSearch) {
                    event.preventDefault();
                    this.tree()?.element.focus();
                    return;
                }
            }

            // Enter in search input focuses tree
            if (event.key === 'Enter' && isInSearch) {
                event.preventDefault();
                this.tree()?.element.focus();
                return;
            }

            // Enter on parent nodes: expand/collapse instead of select
            if (event.key === 'Enter') {
                const treeEl = this.tree()?.element;
                if (!treeEl) return;

                // Find the active item
                const activeItemEl: HTMLElement | null =
                    treeEl.querySelector('[data-active="true"]');
                if (!activeItemEl) return;

                const nodeValue = activeItemEl.getAttribute('data-value');
                if (!nodeValue) return;

                const node = this.findNodeByValue(nodeValue);
                if (!node || node.disabled) return;

                // Only intercept Enter for parent nodes
                if (node.children?.length) {
                    event.preventDefault();
                    event.stopImmediatePropagation();
                    // Use setTimeout to escape Angular's change detection cycle
                    setTimeout(() => {
                        node.expanded = !node.expanded;
                        this.cdr.detectChanges();
                    }, 0);
                    return;
                }
            }

            // Scroll active item into view on navigation
            const navigationKeys = [
                'ArrowUp',
                'ArrowDown',
                'ArrowLeft',
                'ArrowRight',
                'Home',
                'End',
            ];
            if (navigationKeys.includes(event.key)) {
                requestAnimationFrame(() => {
                    this.tree()?.scrollActiveItemIntoView({ block: 'nearest' });
                });
            }
        };

        // Click handler to close popup when clicking outside
        const clickHandler = (event: MouseEvent) => {
            const target = event.target as HTMLElement;
            // Check if click is inside the component
            const hostEl = this.elementRef.nativeElement;
            if (!hostEl.contains(target)) {
                this.closePopup();
            }
        };

        // Focusout handler to close popup when focus leaves the component
        const focusoutHandler = (event: FocusEvent) => {
            if (!this.isOpen()) return;

            const relatedTarget = event.relatedTarget as HTMLElement | null;
            const hostEl = this.elementRef.nativeElement;

            // If focus is moving outside the component, close popup
            if (!relatedTarget || !hostEl.contains(relatedTarget)) {
                // Use setTimeout to let focus settle before closing
                setTimeout(() => {
                    // Double-check focus is still outside
                    if (!hostEl.contains(document.activeElement)) {
                        this.closePopup();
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
    protected clearSelection(event?: Event): void {
        event?.stopPropagation();
        event?.preventDefault();
        this.value.set([]);
        this.valueChange.emit([]);
        this.selectionChange.emit({ value: [] });
    }

    /** Clear selection and focus trigger (for external use) */
    clearAndFocusInput(event: Event): void {
        event.stopPropagation();
        event.preventDefault();
        this.value.set([]);
        this.valueChange.emit([]);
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

    /** Get reference to combobox input for external focus (compatibility) */
    comboboxInputEl() {
        return this.triggerButton();
    }

    /** Activates the tree popup when host receives Enter/Space (for grid widget pattern). */
    activateTree(event: Event): void {
        event.preventDefault();
        this.openPopup();
    }

    /** Activates the tree popup (for grid widget activation via Enter/Space). */
    activate(): void {
        this.openPopup();
    }
}
