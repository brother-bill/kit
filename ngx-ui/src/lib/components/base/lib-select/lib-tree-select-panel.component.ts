import {
    Component,
    ChangeDetectionStrategy,
    input,
    output,
    ChangeDetectorRef,
    inject,
} from '@angular/core';
import type { TreeSelectOption } from './lib-select-base.component';
import type { TreeSelectConfig } from './lib-tree-select.component';

@Component({
    selector: 'lib-tree-select-panel',
    standalone: true,
    template: `
        <div
            [id]="overlayId()"
            role="tree"
            [attr.aria-label]="ariaLabel()"
            [attr.aria-multiselectable]="config().showCheckboxes"
            [class.lib-tree-select-panel]="!isNested()"
            [class.lib-tree-nested-container]="isNested()">
            @for (option of options(); track option.id) {
            <div class="lib-tree-node">
                <div
                    [id]="option.id"
                    role="treeitem"
                    [attr.aria-selected]="isSelected(option)"
                    [attr.aria-expanded]="hasChildren(option) ? isExpanded(option) : null"
                    [attr.aria-level]="(option.level ?? 0) + 1"
                    [attr.aria-disabled]="option.disabled || !isSelectable(option)"
                    [attr.aria-label]="option.ariaLabel ?? option.label"
                    [tabindex]="-1"
                    [class.lib-tree-option]="true"
                    [class.lib-tree-option-parent]="hasChildren(option)"
                    [class.lib-tree-option-disabled]="option.disabled || !isSelectable(option)"
                    [class.lib-tree-option-selected]="isSelected(option)"
                    [class.lib-tree-option-not-selectable]="!isSelectable(option)"
                    [class.lib-tree-option-active]="option.id === activeDescendantId()"
                    [style.padding-left.px]="
                        (option.level ?? 0) === 0 ? 16 : 32 + (option.level ?? 0) * 32
                    "
                    (click)="handleClick(option, $event)">
                    @if (hasChildren(option)) {
                    <button
                        type="button"
                        class="lib-tree-expand-button"
                        [attr.aria-label]="isExpanded(option) ? 'Collapse' : 'Expand'"
                        tabindex="-1"
                        (mousedown)="$event.preventDefault()"
                        (click)="handleExpansionToggle(option, $event)">
                        <svg
                            viewBox="0 0 24 24"
                            width="20"
                            height="20"
                            fill="currentColor"
                            [class.expanded]="isExpanded(option)">
                            <path d="M10 17l5-5-5-5v10z" />
                        </svg>
                    </button>
                    } @if (config().showCheckboxes) {
                    <input
                        type="checkbox"
                        [checked]="isSelected(option)"
                        [disabled]="option.disabled"
                        [attr.aria-label]="option.label"
                        tabindex="-1"
                        (click)="$event.stopPropagation()" />
                    }

                    <span class="lib-tree-option-label">
                        {{ option.label }}
                    </span>

                    @if (hasChildren(option)) {
                    <span class="lib-tree-option-hint" aria-hidden="true"> (expandable) </span>
                    } @if (isSelected(option) && isSelectable(option)) {
                    <span class="lib-tree-option-checkmark" aria-hidden="true">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                            <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
                        </svg>
                    </span>
                    }
                </div>

                @if (isExpanded(option) && option.children && option.children.length > 0) {
                <div class="lib-tree-children">
                    @for (child of option.children; track child.id) {
                    <lib-tree-select-panel
                        [options]="[child]"
                        [value]="value()"
                        [config]="config()"
                        [overlayId]="overlayId()"
                        [ariaLabel]="ariaLabel()"
                        [activeDescendantId]="activeDescendantId()"
                        [isNested]="true"
                        [isExpandedFn]="isExpandedFn()"
                        (selectionChange)="selectionChange.emit($event)"
                        (expansionToggle)="expansionToggle.emit($event)" />
                    }
                </div>
                }
            </div>
            } @if (options().length === 0) {
            <div class="lib-tree-no-options" role="status">No options available</div>
            }
        </div>
    `,
    styleUrls: ['./lib-tree-select-panel.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LibTreeSelectPanelComponent<T = unknown> {
    private cdr = inject(ChangeDetectorRef);

    options = input.required<TreeSelectOption<T>[]>();
    value = input<T | null>(null);
    config = input.required<TreeSelectConfig>();
    overlayId = input.required<string>();
    ariaLabel = input<string>('Select an option');
    activeDescendantId = input<string | null>(null);
    isNested = input<boolean>(false);
    isExpandedFn = input.required<(option: TreeSelectOption<T>) => boolean>();

    selectionChange = output<TreeSelectOption<T>>();
    expansionToggle = output<TreeSelectOption<T>>();

    isSelected(option: TreeSelectOption<T>): boolean {
        return option.value === this.value();
    }

    hasChildren(option: TreeSelectOption<T>): boolean {
        return !!(option.children && option.children.length > 0);
    }

    isExpanded(option: TreeSelectOption<T>): boolean {
        return this.isExpandedFn()(option);
    }

    isSelectable(option: TreeSelectOption<T>): boolean {
        const hasChildren = this.hasChildren(option);

        if (!hasChildren) {
            return true;
        }

        // Check per-item override first
        if (option.parentSelectable !== undefined) {
            return option.parentSelectable;
        }

        // Then global config
        return this.config().allowParentSelection ?? false;
    }

    handleClick(option: TreeSelectOption<T>, event: MouseEvent): void {
        if (option.disabled) return;

        const hasChildren = this.hasChildren(option);

        if (hasChildren && !this.isSelectable(option)) {
            // If parent is not selectable, just toggle expansion
            this.handleExpansionToggle(option, event);
        } else if (this.isSelectable(option)) {
            // Selectable option, emit selection
            this.selectionChange.emit(option);
        }
    }

    handleExpansionToggle(option: TreeSelectOption<T>, event: Event): void {
        event.stopPropagation();
        this.expansionToggle.emit(option);
    }
}
