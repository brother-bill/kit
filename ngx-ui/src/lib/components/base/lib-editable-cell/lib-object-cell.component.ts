import { CdkOverlayOrigin } from '@angular/cdk/overlay';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    input,
    model,
    output,
    signal,
    type TemplateRef,
    ViewEncapsulation,
} from '@angular/core';
import { LibIconComponent } from '../lib-icon/lib-icon.component';
import { NgTemplateOutlet } from '@angular/common';
import { LibCellEditPanelComponent } from './lib-cell-edit-panel.component';
import { LibOverrideIndicatorComponent } from './lib-override-indicator.component';
import { LibCellErrorIndicatorComponent } from './lib-cell-error-indicator.component';
import { LibToolTipDirective } from '../lib-tooltip/lib-tooltip.directive';
import type { CellEditSaveEvent } from './lib-editable-cell.types';

/**
 * Context provided to the display template
 */
export interface ObjectCellDisplayContext<T> {
    $implicit: T | null;
    value: T | null;
    hasOverride: boolean;
}

/**
 * Context provided to the editor template
 */
export interface ObjectCellEditorContext<T> {
    $implicit: T | null;
    value: T | null;
    originalValue: T | null;
    onValueChange: (value: T | null) => void;
    /** Whether the editor panel is open */
    isOpen: boolean;
}

/**
 * Object editable cell component for complex values like categories or accounts.
 *
 * This component allows custom templates for both display and editing.
 * The editor template is projected into the panel body, with footer action buttons
 * provided by the base panel.
 *
 * Features:
 * - Custom display template for showing the value
 * - Custom editor template for selecting/modifying the value
 * - Shows override indicator when value differs from original
 * - Single-select mode for tree/list selectors
 *
 * Leading and trailing content (a logo, a status pill) is projected INSIDE
 * the cell's button with `libCellLeading` / `libCellTrailing`, so the whole
 * cell is one focus target with one outline, and the editor panel opens flush
 * with the cell's left edge. Name what the projected content says through
 * `labelSuffix` — the button's aria-label replaces its content for AT.
 *
 * Usage:
 * ```html
 * <lib-object-cell
 *   [value]="transaction.category"
 *   [originalValue]="transaction.original_category"
 *   [displayText]="getCategoryLabel(transaction.category)"
 *   [disabled]="isUpcoming"
 *   (save)="onSaveCategory($event)"
 *   (undo)="onUndoCategory()">
 *   <img libCellLeading [src]="logo" alt="" />
 *   <lib-info-pill libCellTrailing>pending</lib-info-pill>
 *
 *   <!-- Custom editor content -->
 *   <ng-template #editorTemplate let-ctx>
 *     <lib-pill-tree-inline
 *       [options]="categoryOptions"
 *       [value]="ctx.value"
 *       (valueChange)="ctx.onValueChange($event)"
 *       [singleSelect]="true" />
 *   </ng-template>
 * </lib-object-cell>
 * ```
 */
@Component({
    selector: 'lib-object-cell',
    imports: [
        CdkOverlayOrigin,
        NgTemplateOutlet,
        LibIconComponent,
        LibCellEditPanelComponent,
        LibOverrideIndicatorComponent,
        LibCellErrorIndicatorComponent,
        LibToolTipDirective,
    ],
    template: `
        <button
            #cellTrigger="cdkOverlayOrigin"
            cdkOverlayOrigin
            type="button"
            class="lib-object-cell"
            [class.is-editing]="isEditing()"
            [class.has-override]="hasOverride()"
            [class.is-placeholder]="!displayText()"
            [class.is-readonly]="readonly()"
            [class.is-disabled]="disabled()"
            [attr.aria-disabled]="disabled() || null"
            [attr.aria-label]="ariaLabel()"
            [class.lib-cell-has-error]="!!error()"
            [attr.aria-invalid]="error() ? 'true' : null"
            [libTooltip]="error() ?? ''"
            libTooltipPosition="above"
            (click)="onCellClick($event)"
            (keydown)="onCellKeydown($event)">
            <lib-override-indicator [show]="hasOverride()" [tooltip]="overrideTooltip()" />
            <lib-cell-error-indicator [show]="!!error()" />
            <ng-content select="[libCellLeading]" />

            @if (displayTemplate(); as template) {
            <ng-container
                [ngTemplateOutlet]="template"
                [ngTemplateOutletContext]="displayContext()" />
            } @else { @if (icon()) {
            <lib-icon class="cell-icon" [name]="icon()" />
            }
            <span class="cell-value">
                {{ displayText() || placeholder() }}
            </span>
            }
            <ng-content select="[libCellTrailing]" />
        </button>

        <lib-cell-edit-panel
            [origin]="cellTrigger"
            [isOpen]="isEditing()"
            [hasOverride]="hasOverride()"
            [isSaving]="isSaving()"
            [canSave]="canSave()"
            [noPadding]="noPadding()"
            [useBackdrop]="useBackdrop()"
            [ariaLabel]="'Edit ' + label()"
            (save)="onSave()"
            (cancel)="onCancel()"
            (undo)="onUndo()"
            (closed)="onPanelClosed()">
            @if (editorTemplate(); as template) {
            <ng-container
                [ngTemplateOutlet]="template"
                [ngTemplateOutletContext]="editorContext()" />
            }
        </lib-cell-edit-panel>
    `,
    styles: [
        `
            /* The element, not :host: under ViewEncapsulation.None Angular
               emits :host verbatim and it matches nothing (audit LIB-28;
               scripts/lint-dead-host.mjs). Contents, so the button is the
               box that fills the grid td. */
            lib-object-cell {
                display: contents;
            }

            .lib-object-cell {
                /* Reset button defaults */
                appearance: none;
                border: none;
                background: transparent;
                font: inherit;
                color: inherit;
                text-align: left;

                /* Cell layout */
                position: relative;
                display: flex;
                align-items: center;
                gap: 0.5rem;
                /* Fill entire td (td has no padding when containing editable cell) */
                width: 100%;
                height: 100%;
                /* max(<px>, <px/16 rem>) (styles/_tokens.scss): the cell grows
                   with --lib-ui-scale, never below today's size in material's
                   87.5% root. All four editable cells share this padding so
                   a row stays aligned at every scale. */
                padding: max(8px, 0.5rem) max(12px, 0.75rem);
                cursor: pointer;
                transition: background-color var(--ui-motion-state);
                box-sizing: border-box;

                &.is-readonly {
                    cursor: default;
                }

                &:hover:not(.is-disabled):not(.is-readonly) {
                    background-color: color-mix(
                        in srgb,
                        var(--ui-primary, #6750a4) 8%,
                        transparent
                    );
                }

                &:focus-visible {
                    outline: 2px solid var(--ui-primary, #6750a4);
                    outline-offset: -2px;
                }

                &.is-editing {
                    background-color: color-mix(
                        in srgb,
                        var(--ui-primary, #6750a4) 12%,
                        transparent
                    );
                    outline: 2px solid var(--ui-primary, #6750a4);
                    outline-offset: -2px;
                }

                /* aria-disabled, not native disabled: a disabled button
                   swallows clicks, and this button is the whole cell — a
                   click on it must still reach the row to select it. Only
                   the value dims; projected logos and pills keep full
                   contrast. */
                &.is-disabled {
                    cursor: default;

                    > :not([libCellLeading]):not([libCellTrailing]) {
                        opacity: 0.6;
                    }
                }

                &.is-placeholder .cell-value {
                    color: var(--ui-on-surface-variant, #49454e);
                    font-style: italic;
                }

                &.has-override .cell-value {
                    font-weight: 500;
                }

                .cell-icon {
                    font-size: 1.125rem;
                    width: 1.125rem;
                    height: 1.125rem;
                    color: var(--ui-on-surface-variant, #49454e);
                    flex-shrink: 0;
                }

                .cell-value {
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    flex: 1;
                }

                /* Projected slots sit inside the button, so the button — its
                   hover wash, its focus ring, the panel's anchor — is the
                   whole cell. Leading content (a logo) keeps its size; trailing
                   content (a status pill) is pushed to the end edge. */
                > [libCellLeading] {
                    flex-shrink: 0;
                }

                > [libCellTrailing] {
                    flex-shrink: 0;
                    margin-inline-start: auto;
                }
            }
        `,
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        class: 'lib-object-cell-host',
    },
})
export class LibObjectCellComponent<T = unknown> {
    /** The current value */
    value = input<T | null>(null);

    /** The original value (before any override) */
    originalValue = input<T | null | undefined>(undefined);

    /** Display text for the cell (when not using custom template) */
    displayText = input<string>('');

    /** Icon to display before the value */
    icon = input<string>('');

    /** Label for the field */
    label = input<string>('Value');

    /**
     * Appended to the accessible name — for what projected leading/trailing
     * content says (e.g. "pending"), which the button's aria-label would
     * otherwise hide from assistive technology.
     */
    labelSuffix = input<string>('');

    /** Placeholder text when value is empty */
    placeholder = input<string>('—');

    /** Tooltip for the override indicator */
    overrideTooltip = input<string>('Value has been modified');

    /** Whether the cell is disabled */
    disabled = input<boolean>(false);

    /**
     * Why the last save of this cell failed; null when it did not. Marks the
     * cell invalid (icon, outline, `aria-invalid`) and puts the text in its
     * tooltip, which shows on hover and focus and is the button's accessible
     * description. The host owns it: set it when a save fails, clear it on
     * the next attempt.
     */
    error = input<string | null>(null);

    /**
     * Display-only mode: full enabled visuals (no dim, no hover edit
     * affordance), never opens the editor, still emits `rowClick` on click.
     */
    readonly = input<boolean>(false);

    /** Custom function to compare values for equality */
    compareWith = input<(a: T | null, b: T | null) => boolean>((a, b) => a === b);

    /** Whether to remove padding from panel body (useful for tree editors) */
    noPadding = input<boolean>(false);

    /** Whether to use a backdrop (set to false to allow clicking other cells while panel is open) */
    useBackdrop = input<boolean>(true);

    /** Whether a save operation is in progress */
    isSaving = model<boolean>(false);

    /** Emitted when save is clicked */
    save = output<CellEditSaveEvent<T | null>>();

    /** Emitted when undo is clicked (reset override) */
    undo = output<void>();

    /** Emitted when the cell is clicked (for row selection) */
    rowClick = output<void>();

    /** Custom display template */
    displayTemplate = contentChild<TemplateRef<ObjectCellDisplayContext<T>>>('displayTemplate');

    /** Custom editor template */
    editorTemplate = contentChild<TemplateRef<ObjectCellEditorContext<T>>>('editorTemplate');

    /** Whether the cell is in edit mode */
    isEditing = signal(false);

    /** The value being edited */
    editedValue = signal<T | null>(null);

    /** Whether there is an override */
    hasOverride = computed(() => {
        const original = this.originalValue();
        if (original === undefined) return false;
        return !this.compareWith()(this.value(), original);
    });

    /** ARIA label for the cell */
    ariaLabel = computed(() => {
        const text = this.displayText() || this.placeholder();
        const suffix = this.labelSuffix() ? `, ${this.labelSuffix()}` : '';
        const base = `${this.label()}: ${text}${suffix}${this.hasOverride() ? ' (modified)' : ''}`;
        return this.readonly() || this.disabled() ? base : `${base}. Click to edit.`;
    });

    /** Whether the current value can be saved */
    canSave = computed(() => {
        const edited = this.editedValue();
        const current = this.value();
        return !this.compareWith()(edited, current);
    });

    /** Context for the display template */
    displayContext = computed<ObjectCellDisplayContext<T>>(() => ({
        $implicit: this.value(),
        value: this.value(),
        hasOverride: this.hasOverride(),
    }));

    /** Context for the editor template */
    editorContext = computed<ObjectCellEditorContext<T>>(() => ({
        $implicit: this.editedValue(),
        value: this.editedValue(),
        originalValue: this.originalValue() ?? null,
        onValueChange: (value: T | null) => this.onEditorValueChange(value),
        isOpen: this.isEditing(),
    }));

    /** Handle cell click */
    protected onCellClick(event: MouseEvent): void {
        // With modifier keys, let the event bubble up for range/toggle selection
        if (event.shiftKey || event.ctrlKey || event.metaKey) {
            return;
        }

        // Without modifiers, emit rowClick to select just this row, then open panel
        this.rowClick.emit();

        // Readonly and disabled: never open the editor; let the click bubble
        // so host tables can handle native row selection.
        if (this.readonly() || this.disabled()) return;

        event.stopPropagation();
        this.startEdit();
    }

    /** Handle cell keydown */
    protected onCellKeydown(event: KeyboardEvent): void {
        if (this.disabled() || this.readonly()) return;

        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            event.stopPropagation();
            this.startEdit();
        }
    }

    /** Start editing */
    private startEdit(): void {
        if (this.isEditing() || this.disabled() || this.readonly()) return;
        this.editedValue.set(this.value());
        this.isEditing.set(true);
    }

    /** Handle value change from editor */
    private onEditorValueChange(value: T | null): void {
        this.editedValue.set(value);
    }

    /** Handle save */
    protected onSave(): void {
        if (this.isSaving()) return;

        this.save.emit({
            value: this.editedValue(),
            originalValue: this.value(),
        });
    }

    /** Handle cancel */
    protected onCancel(): void {
        this.isEditing.set(false);
        this.editedValue.set(null);
    }

    /** Handle undo */
    protected onUndo(): void {
        this.undo.emit();
    }

    /** Handle panel closed */
    protected onPanelClosed(): void {
        this.isEditing.set(false);
        this.editedValue.set(null);
    }

    /** Public method to close the edit panel (called after successful save) */
    closeEdit(): void {
        this.isEditing.set(false);
        this.editedValue.set(null);
        this.isSaving.set(false);
    }
}
