import { Tree, TreeItem, TreeItemGroup } from '@angular/aria/tree';
import { LibFormFieldComponent, LibInputDirective, LibPrefixDirective } from '../lib-form-field';
import { NgTemplateOutlet } from '@angular/common';
import {
    afterRenderEffect,
    ChangeDetectionStrategy,
    ChangeDetectorRef,
    Component,
    computed,
    type ElementRef,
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
import { _IdGenerator } from '@angular/cdk/a11y';
import type { PillTreeNode } from '../lib-pill-tree/lib-pill-tree.types';

/**
 * Internal node type with mutable expanded state
 */
interface InternalTreeNode extends PillTreeNode {
    expanded: boolean;
    children?: InternalTreeNode[];
}

/**
 * Inline tree select component for single-select scenarios.
 * Used within the object cell editor panel.
 *
 * Features:
 * - Single selection mode
 * - Search filtering
 * - Keyboard navigation
 * - No footer (parent panel handles actions)
 *
 * Usage:
 * ```html
 * <lib-tree-select-inline
 *   [options]="categoryOptions"
 *   [(value)]="selectedCategory"
 *   [searchable]="true" />
 * ```
 */
@Component({
    selector: 'lib-tree-select-inline',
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
    ],
    template: `
        @if (searchable()) {
        <div class="search-header">
            <lib-form-field [reserveSubscript]="false" class="search-field">
                <lib-icon libPrefix name="search" />
                <input
                    #searchInput
                    libInput
                    type="text"
                    [placeholder]="searchPlaceholder()"
                    [ngModel]="searchQuery()"
                    (ngModelChange)="searchQuery.set($event)"
                    (keydown)="onSearchKeydown($event)" />
            </lib-form-field>
        </div>
        }

        <div class="tree-body">
            @if (filteredNodes().length === 0) {
            <div class="empty-state" role="status">No options found</div>
            } @else {
            <ul
                #treeRef="ngTree"
                ngTree
                [id]="treeId"
                [multi]="false"
                selectionMode="explicit"
                focusMode="roving"
                [(values)]="selectedValues"
                class="tree-list">
                <ng-template
                    [ngTemplateOutlet]="treeNodesTpl"
                    [ngTemplateOutletContext]="{ nodes: filteredNodes(), parent: treeRef }" />
            </ul>
            }
        </div>

        <!-- Recursive tree nodes template -->
        <ng-template #treeNodesTpl let-nodes="nodes" let-parent="parent">
            @for (node of nodes; track node.value) {
            <li
                ngTreeItem
                [parent]="parent"
                [value]="node.value"
                [label]="node.label"
                [disabled]="node.disabled"
                [(expanded)]="node.expanded"
                [attr.data-value]="node.value"
                class="tree-item"
                [class.has-children]="node.children?.length"
                [class.is-selected]="isSelected(node.value)"
                [class.is-parent-non-selectable]="leafOnlySelection() && node.children?.length"
                #treeItem="ngTreeItem">
                <!-- Expand/collapse chevron -->
                @if (node.children?.length) {
                <span class="chevron" aria-hidden="true">
                    <lib-icon [name]="treeItem.expanded() ? 'expand_more' : 'chevron_right'" />
                </span>
                } @else {
                <span class="chevron-spacer"></span>
                }

                <!-- Node icon -->
                @if (node.icon) {
                <lib-icon class="node-icon" aria-hidden="true" [name]="node.icon" />
                }

                <!-- Label -->
                <span class="node-label">{{ node.label }}</span>

                <!-- Selected indicator -->
                @if (isSelected(node.value)) {
                <lib-icon class="check-icon" aria-hidden="true" name="check" />
                }
            </li>

            <!-- Children group -->
            @if (node.children?.length) {
            <ul role="group" class="tree-group" [class.is-expanded]="treeItem.expanded()">
                <ng-template ngTreeItemGroup [ownedBy]="treeItem" #group="ngTreeItemGroup">
                    <ng-template
                        [ngTemplateOutlet]="treeNodesTpl"
                        [ngTemplateOutletContext]="{ nodes: node.children, parent: group }" />
                </ng-template>
            </ul>
            } }
        </ng-template>
    `,
    styles: [
        `
            /*
             * A flex COLUMN, not a block. The host is a flex item of the
             * panel body, so it has to pass the panel's height budget down to
             * .tree-body — otherwise, when the overlay is compressed (a cell
             * near the bottom of a tall table), the tree keeps its natural
             * height, spills past the panel's footer, and gets clipped by the
             * panel's overflow:hidden while its own overflow-y never engages.
             * The options past the cut then cannot be reached at all.
             */
            /*
             * SCOPED to the host element. These class names (.tree-body,
             * .tree-item, .search-header, …) are the same ones
             * lib-pill-tree-panel uses, and this component is
             * ViewEncapsulation.None — unscoped, its rules bled into every
             * pill filter popup on the page (the popup's tree was inheriting
             * this component's max-height instead of its own).
             */
            lib-tree-select-inline {
                /*
                 * A flex COLUMN, not a block, and matched on the ELEMENT — not
                 * :host, which does nothing in a ViewEncapsulation.None
                 * component (Angular emits it verbatim into the document,
                 * where it matches nothing).
                 *
                 * The host is a flex item of the panel body, so it has to pass
                 * the panel's height budget down to .tree-body — otherwise,
                 * when the overlay is compressed (a cell near the bottom of a
                 * tall table), the tree keeps its natural height, spills past
                 * the panel's footer and is clipped by the panel's
                 * overflow:hidden while its own overflow-y never engages. The
                 * options past the cut then cannot be reached at all.
                 */
                display: flex;
                flex-direction: column;
                min-height: 0;
                font-size: 0.9rem;

                /*
                 * Inset the search box from the panel edge — matches
                 * pill-tree-popup's search-header. Flush at padding 0 the field's
                 * own border and focus ring sat exactly on the panel boundary,
                 * where the panel's overflow:hidden + border-radius shaved the
                 * top edge off (the search icon looked cut in half).
                 *
                 * flex-shrink: 0 so a compressed panel eats into the scrollable
                 * list, never into the search box.
                 */
                .search-header {
                    flex: 0 0 auto;
                    padding: 0.5rem 0.5rem 0.25rem;

                    lib-form-field {
                        width: 100%;
                    }
                }

                .tree-body {
                    /* The scroll container: takes the leftover height, capped at
                       16rem when there is more room than the list needs. */
                    flex: 1 1 auto;
                    min-height: 0;
                    max-height: 16rem;
                    overflow-y: auto;
                    /* Match pill-tree-popup tree-body padding */
                    padding: 0.25rem 0;

                    &:focus,
                    &:focus-visible {
                        outline: none;
                    }
                }

                .tree-list {
                    list-style: none;
                    margin: 0;
                    padding: 0;

                    &:focus,
                    &:focus-visible {
                        outline: none;
                    }
                }

                /* Animated tree group - matches pill-tree-panel */
                .tree-group {
                    list-style: none;
                    margin: 0;
                    padding: 0;

                    /* Hidden state - animated */
                    max-height: 0;
                    overflow: hidden;
                    visibility: hidden;
                    opacity: 0;
                    transition: max-height 200ms ease-in, visibility 0s 200ms, opacity 150ms ease-in;

                    /* Expanded state */
                    &.is-expanded {
                        max-height: 1000px;
                        visibility: visible;
                        opacity: 1;
                        transition: max-height 200ms ease-out, visibility 0s, opacity 150ms ease-out;
                    }
                }

                .tree-item {
                    cursor: pointer;
                    list-style: none;
                    display: flex;
                    align-items: center;
                    gap: 0.25rem;
                    padding: 0.25rem 0.75rem;
                    border-radius: 0.25rem;
                    min-height: 2rem;
                    margin: 0 0.25rem;

                    &:hover {
                        background-color: color-mix(in srgb, var(--ui-on-surface) 8%, transparent);
                    }

                    &:focus,
                    &:focus-visible {
                        outline: none;
                        background-color: color-mix(in srgb, var(--ui-on-surface) 8%, transparent);
                    }

                    &.is-selected,
                    &[aria-selected='true'] {
                        background-color: color-mix(in srgb, var(--ui-primary) 8%, transparent);
                    }

                    &[aria-disabled='true'] {
                        opacity: 0.5;
                        cursor: default;
                    }

                    &.has-children {
                        font-weight: 500;
                    }

                    /* Parent nodes that can't be selected (leaf-only mode) */
                    &.is-parent-non-selectable {
                        .node-label {
                            color: var(--ui-on-surface-variant);
                        }

                        &:hover {
                            background-color: color-mix(
                                in srgb,
                                var(--ui-on-surface) 4%,
                                transparent
                            );
                        }
                    }
                }

                /* Child items indentation */
                .tree-group .tree-item {
                    padding-left: 2rem;
                }

                /*
                 * Active item ring (Angular Aria's data-active), only while the
                 * tree holds focus. Roving focus keeps an active item while
                 * focus sits in the search box; unscoped, the ring there was a
                 * second focus indicator beside the search field's. Inset so
                 * the panel's overflow never clips it (WCAG 2.4.11).
                 */
                .tree-list:focus-within .tree-item[data-active='true'] {
                    outline: 2px solid var(--ui-primary);
                    outline-offset: -2px;
                }

                .chevron {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    width: 1.25rem;
                    height: 1.25rem;
                    color: var(--ui-on-surface-variant);
                    flex-shrink: 0;
                    pointer-events: none;

                    lib-icon {
                        font-size: 1.125rem;
                        width: 1.125rem;
                        height: 1.125rem;
                        line-height: 1;
                        transition: transform 0.2s ease;
                    }
                }

                .chevron-spacer {
                    width: 1.25rem;
                    flex-shrink: 0;
                }

                .node-icon {
                    font-size: 1.25rem;
                    width: 1.25rem;
                    height: 1.25rem;
                    line-height: 1;
                    flex-shrink: 0;
                    color: var(--ui-on-surface-variant);
                }

                .tree-item.is-selected .node-icon,
                .tree-item[aria-selected='true'] .node-icon {
                    color: var(--ui-primary);
                }

                .node-label {
                    flex: 1;
                    min-width: 0;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                    user-select: none;
                }

                .check-icon {
                    font-size: 1.125rem;
                    width: 1.125rem;
                    height: 1.125rem;
                    line-height: 1;
                    flex-shrink: 0;
                    color: var(--ui-primary);
                    margin-left: auto;
                }

                .empty-state {
                    padding: 1.5rem;
                    text-align: center;
                    color: var(--ui-on-surface-variant);
                    font-size: 0.9rem;
                }
            }
        `,
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
})
export class LibTreeSelectInlineComponent {
    /** Tree options */
    options = input<PillTreeNode[]>([]);

    /** Currently selected value (single select) */
    value = model<string | null>(null);

    /** Whether to show search input */
    searchable = input<boolean>(true);

    /** Search placeholder text */
    searchPlaceholder = input<string>('Search...');

    /** Whether only leaf nodes (without children) can be selected */
    leafOnlySelection = input<boolean>(false);

    /** Whether the panel is open (used to trigger scroll to selection on open) */
    isOpen = input<boolean>(false);

    /** Emitted when selection changes */
    valueChange = output<string | null>();

    /** Reference to the tree */
    treeRef = viewChild<Tree<string>>(Tree);

    /** Reference to the search input */
    searchInputEl = viewChild<ElementRef<HTMLInputElement>>('searchInput');

    /** ID generator */
    private idGenerator = inject(_IdGenerator);

    /** Change detector ref */
    private cdr = inject(ChangeDetectorRef);

    /** Unique ID for the tree */
    readonly treeId = this.idGenerator.getId('lib-tree-select-inline-');

    /** Search query */
    searchQuery = signal<string>('');

    /** Internal mutable tree nodes */
    protected treeNodes = signal<InternalTreeNode[]>([]);

    /** Internal selected values array (tree expects array for multi=false too) */
    selectedValues = signal<string[]>([]);

    /** Filtered tree nodes based on search query */
    protected filteredNodes = computed(() => {
        const query = this.searchQuery().toLowerCase().trim();
        const nodes = this.treeNodes();
        if (!query) return nodes;
        return this.filterNodesRecursive(nodes, query);
    });

    /** Track previous isOpen state for change detection */
    private wasOpen = false;

    constructor() {
        // Initialize internal nodes from options input
        afterRenderEffect(() => {
            const options = this.options();
            const nodes = this.createInternalNodes(options);
            this.treeNodes.set(nodes);
        });

        // Sync value to selectedValues array
        afterRenderEffect(() => {
            const val = this.value();
            this.selectedValues.set(val ? [val] : []);
        });

        // Watch isOpen changes to expand and scroll to selection when panel opens
        afterRenderEffect(() => {
            const open = this.isOpen();
            const val = this.value();
            const nodes = this.treeNodes();

            if (open && !this.wasOpen && val && nodes.length > 0) {
                // Panel just opened - expand to selection and scroll immediately
                this.expandToSelection(val, nodes);
                this.treeNodes.set([...nodes]); // Trigger re-render
                // Use requestAnimationFrame for smoother scroll without jitter
                requestAnimationFrame(() => {
                    requestAnimationFrame(() => {
                        this.scrollToSelection(val);
                    });
                });
            }

            this.wasOpen = open;
        });

        // Watch selectedValues changes and emit (filtering out parent nodes if needed)
        afterRenderEffect(() => {
            const values = this.selectedValues();
            const newValue = values.length > 0 ? values[0] : null;
            const currentValue = this.value();

            // If leafOnlySelection is enabled, reject parent node selections
            if (newValue && this.leafOnlySelection() && this.isParentNode(newValue)) {
                // Reset to previous value - parent nodes can't be selected
                this.selectedValues.set(currentValue ? [currentValue] : []);
                return;
            }

            if (newValue !== currentValue) {
                this.value.set(newValue);
                this.valueChange.emit(newValue);
            }
        });
    }

    /** Expand parent nodes to reveal a selected value */
    private expandToSelection(value: string, nodes: InternalTreeNode[]): boolean {
        for (const node of nodes) {
            if (node.value === value) {
                return true; // Found it
            }
            if (node.children) {
                const found = this.expandToSelection(value, node.children);
                if (found) {
                    node.expanded = true; // Expand this parent
                    return true;
                }
            }
        }
        return false;
    }

    /** Scroll to the selected item in the tree */
    private scrollToSelection(value: string): void {
        // The tree-body is the scrollable container
        const treeBody = this.treeRef()?.element.closest('.tree-body');
        if (!treeBody) return;

        const selectedItem = treeBody.querySelector(
            `[data-value="${value}"]`,
        ) as HTMLElement | null;
        selectedItem?.scrollIntoView({ block: 'center', behavior: 'auto' });
    }

    /** Check if a value corresponds to a parent node (has children) */
    private isParentNode(value: string): boolean {
        return this.findNodeHasChildren(this.treeNodes(), value);
    }

    /** Recursively find if a node with given value has children */
    private findNodeHasChildren(nodes: InternalTreeNode[], value: string): boolean {
        for (const node of nodes) {
            if (node.value === value) {
                return !!(node.children && node.children.length > 0);
            }
            if (node.children) {
                const found = this.findNodeHasChildren(node.children, value);
                if (found) return true;
            }
        }
        return false;
    }

    /** Check if a value is selected */
    protected isSelected(value: string): boolean {
        return this.value() === value;
    }

    /**
     * Handle search keydown: Up/Down hand focus to the tree's active item.
     * Roving tabindex marks it as the tree's one tabbable element; focusing
     * it (not the tree list, which is tabindex -1) is what lets a screen
     * reader announce the item and draws its ring.
     */
    protected onSearchKeydown(event: KeyboardEvent): void {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            const treeEl = this.treeRef()?.element;
            const activeItem = treeEl?.querySelector<HTMLElement>('.tree-item[tabindex="0"]');
            (activeItem ?? treeEl)?.focus();
        }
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
}
