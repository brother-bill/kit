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
import {
    createInternalNodes,
    filterTreeNodes,
    isParentTreeNode,
    type ExpandableTreeNode,
} from '../lib-tree-shared/tree-nodes';

/**
 * Internal node type with mutable expanded state
 */
type InternalTreeNode = ExpandableTreeNode<boolean>;

/** Expansion is a plain boolean, mutated in place by expandToSelection. */
const expandedFlag = (expanded: boolean): boolean => expanded;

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
    styleUrl: './lib-tree-select-inline.component.scss',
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
    protected filteredNodes = computed(() =>
        filterTreeNodes(this.treeNodes(), this.searchQuery(), expandedFlag),
    );

    /** Track previous isOpen state for change detection */
    private wasOpen = false;

    constructor() {
        // Initialize internal nodes from options input
        afterRenderEffect(() => {
            const options = this.options();
            const nodes = createInternalNodes(options, expandedFlag);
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
        return isParentTreeNode(this.treeNodes(), value);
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
}
