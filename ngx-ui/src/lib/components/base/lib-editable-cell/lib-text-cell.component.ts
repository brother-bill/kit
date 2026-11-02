import { CdkOverlayOrigin } from '@angular/cdk/overlay';
import {
    afterRenderEffect,
    ChangeDetectionStrategy,
    Component,
    computed,
    type ElementRef,
    input,
    model,
    output,
    signal,
    viewChild,
    ViewEncapsulation,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LibCellEditPanelComponent } from './lib-cell-edit-panel.component';
import { LibOverrideIndicatorComponent } from './lib-override-indicator.component';
import { LibCellErrorIndicatorComponent } from './lib-cell-error-indicator.component';
import { LibToolTipDirective } from '../lib-tooltip/lib-tooltip.directive';
import type { CellEditSaveEvent } from './lib-editable-cell.types';

/**
 * Text editable cell component with inline editing.
 * The entire cell is the click target. When editing, the cell becomes an input.
 * The panel only contains footer action buttons (Cancel/Undo + Ok).
 *
 * Usage:
 * ```html
 * <lib-text-cell
 *   [value]="transaction.merchant_name"
 *   [originalValue]="transaction.original_merchant_name"
 *   [placeholder]="'No merchant'"
 *   [disabled]="isUpcoming"
 *   (save)="onSaveMerchant($event)"
 *   (undo)="onUndoMerchant()" />
 * ```
 */
@Component({
    selector: 'lib-text-cell',
    imports: [
        CdkOverlayOrigin,
        FormsModule,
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
            class="lib-text-cell"
            [class.is-editing]="isEditing()"
            [class.has-override]="hasOverride()"
            [class.is-placeholder]="!isEditing() && !displayValue()"
            [disabled]="disabled()"
            [attr.aria-label]="ariaLabel()"
            [class.lib-cell-has-error]="!!error()"
            [attr.aria-invalid]="error() ? 'true' : null"
            [libTooltip]="error() ?? ''"
            libTooltipPosition="above"
            (click)="onCellClick($event)"
            (keydown)="onCellKeydown($event)">
            <lib-override-indicator [show]="hasOverride()" [tooltip]="overrideTooltip()" />
            <lib-cell-error-indicator [show]="!!error()" />

            @if (isEditing()) {
            <input
                #inputElement
                type="text"
                class="cell-input"
                [ngModel]="editedValue()"
                (ngModelChange)="onInputChange($event)"
                (keydown)="onInputKeydown($event)"
                [placeholder]="placeholder()"
                [attr.aria-label]="'Enter ' + label()" />
            } @else {
            <span class="cell-value">
                {{ displayValue() || placeholder() }}
            </span>
            }
        </button>

        <lib-cell-edit-panel
            #editPanel
            [origin]="cellTrigger"
            [isOpen]="isEditing()"
            [hasOverride]="hasOverride()"
            [isSaving]="isSaving()"
            [canSave]="canSave()"
            [ariaLabel]="'Edit ' + label()"
            [autoFocus]="false"
            [closeOnTab]="false"
            [closeOnArrowKeys]="false"
            [useBackdrop]="false"
            (save)="onSave()"
            (cancel)="onCancel()"
            (undo)="onUndo()"
            (closed)="onPanelClosed()"
            (requestFocusOrigin)="focusInput()">
            <!-- No body content - inline editing in cell -->
        </lib-cell-edit-panel>
    `,
    styles: [
        `
            :host {
                display: contents;
            }

            .lib-text-cell {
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
                width: 100%;
                height: 100%;
                /* max(<px>, <px/16 rem>) (styles/_tokens.scss): the cell grows
                   with --lib-ui-scale, never below today's size in material's
                   87.5% root. All four editable cells share this padding so
                   a row stays aligned at every scale. */
                padding: max(8px, 0.5rem) max(12px, 0.75rem);
                cursor: pointer;
                transition: background-color 0.15s ease;
                box-sizing: border-box;

                &:hover:not(:disabled):not(.is-editing) {
                    background-color: color-mix(
                        in srgb,
                        var(--ui-primary, #6750a4) 8%,
                        transparent
                    );
                }

                &:focus-visible:not(.is-editing) {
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

                &:disabled {
                    cursor: default;
                    opacity: 0.6;
                }

                &.is-placeholder .cell-value {
                    color: var(--ui-on-surface-variant, #49454e);
                    font-style: italic;
                }

                &.has-override .cell-value {
                    font-weight: 500;
                }

                .cell-value {
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    flex: 1;
                }

                .cell-input {
                    width: 100%;
                    height: 100%;
                    border: none;
                    background: transparent;
                    font: inherit;
                    color: inherit;
                    outline: none;
                    padding: 0;
                    flex: 1;

                    &::placeholder {
                        color: var(--ui-on-surface-variant, #49454e);
                        font-style: italic;
                    }
                }
            }
        `,
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        class: 'lib-text-cell-host',
    },
})
export class LibTextCellComponent {
    /** The current value to display (may be override or original) */
    value = input<string | null | undefined>(null);

    /** The original value (before any override) - pass only when override exists */
    originalValue = input<string | null | undefined>(undefined);

    /** Whether there is an override (explicit signal from parent) */
    // eslint-disable-next-line @angular-eslint/no-input-rename
    hasOverrideInput = input<boolean>(false, { alias: 'hasOverride' });

    /** Label for the field */
    label = input<string>('Text');

    /** Placeholder text when value is empty */
    placeholder = input<string>('—');

    /** Tooltip for the override indicator */
    overrideTooltip = input<string>('Value has been modified');

    /** Whether the cell is disabled (e.g., for upcoming transactions) */
    disabled = input<boolean>(false);

    /**
     * Why the last save of this cell failed; null when it did not. Marks the
     * cell invalid (icon, outline, `aria-invalid`) and puts the text in its
     * tooltip, which shows on hover and focus and is the button's accessible
     * description. The host owns it: set it when a save fails, clear it on
     * the next attempt.
     */
    error = input<string | null>(null);

    /** Whether a save operation is in progress */
    isSaving = model<boolean>(false);

    /** Emitted when save is clicked */
    save = output<CellEditSaveEvent<string | null>>();

    /** Emitted when undo is clicked (reset override) */
    undo = output<void>();

    /** Emitted when the cell is clicked (for row selection) */
    rowClick = output<void>();

    /** Reference to the input element */
    inputElement = viewChild<ElementRef<HTMLInputElement>>('inputElement');

    /** Reference to the cell trigger (CdkOverlayOrigin) for refocusing */
    cellTriggerRef = viewChild<CdkOverlayOrigin>('cellTrigger');

    /** Reference to the edit panel for Tab focus cycling */
    editPanelRef = viewChild<LibCellEditPanelComponent>('editPanel');

    /** Whether the cell is in edit mode */
    isEditing = signal(false);

    /** The value being edited */
    editedValue = signal<string | null>(null);

    /** Whether there is an override - use explicit input or fallback to originalValue check */
    hasOverride = computed(() => {
        // Use explicit hasOverride input if provided
        if (this.hasOverrideInput()) return true;
        // Fallback: check if originalValue is provided (means there's an override)
        const original = this.originalValue();
        return original !== undefined;
    });

    /** The value to display */
    displayValue = computed(() => this.value() ?? '');

    /** ARIA label for the cell */
    ariaLabel = computed(() => {
        const val = this.displayValue() || this.placeholder();
        return `${this.label()}: ${val}${this.hasOverride() ? ' (modified)' : ''}. Click to edit.`;
    });

    /** Whether the current value can be saved */
    canSave = computed(() => {
        const edited = this.editedValue();
        const current = this.value();
        // Allow save if value has changed (including to empty string)
        return edited !== current;
    });

    constructor() {
        // Focus input when editing starts
        afterRenderEffect(() => {
            if (this.isEditing()) {
                setTimeout(() => {
                    const input = this.inputElement()?.nativeElement;
                    if (input) {
                        input.focus();
                        input.select();
                    }
                }, 50);
            }
        });
    }

    /** Handle cell click */
    protected onCellClick(event: MouseEvent): void {
        // With modifier keys, let the event bubble up for range/toggle selection
        if (event.shiftKey || event.ctrlKey || event.metaKey) {
            return; // Let event bubble up for row selection
        }

        // Without modifiers, emit rowClick to select just this row, then open panel
        this.rowClick.emit();

        event.stopPropagation();
        if (!this.disabled()) {
            this.startEdit();
        }
    }

    /** Handle cell keydown */
    protected onCellKeydown(event: KeyboardEvent): void {
        if (this.disabled()) return;

        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            event.stopPropagation();
            this.startEdit();
        }
    }

    /** Start editing */
    private startEdit(): void {
        if (this.isEditing() || this.disabled()) return;
        this.editedValue.set(this.value() ?? '');
        this.isEditing.set(true);
    }

    /** Handle input change */
    protected onInputChange(value: string): void {
        this.editedValue.set(value || null);
    }

    /** Handle input keydown - Enter saves, Escape cancels, Tab moves to panel */
    protected onInputKeydown(event: KeyboardEvent): void {
        if (event.key === 'Enter') {
            event.preventDefault();
            event.stopPropagation();
            this.onSave();
        } else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            this.onCancel();
        } else if (event.key === 'Tab' && !event.shiftKey) {
            // Tab from input → focus first button in panel
            event.preventDefault();
            event.stopPropagation();
            this.editPanelRef()?.focusFirstButton();
        }
        // Arrow keys work normally for cursor navigation within the input
        // The grid's keydown interceptor skips navigation when an input is focused
    }

    /** Focus the input element (called from panel on Shift+Tab) */
    focusInput(): void {
        // Use setTimeout to ensure focus happens after event handling completes
        // and any focus traps or grid focus handlers have finished
        setTimeout(() => {
            this.inputElement()?.nativeElement.focus();
        }, 0);
    }

    /** Handle save */
    protected onSave(): void {
        if (this.isSaving()) return;

        const edited = this.editedValue();
        this.save.emit({
            value: edited,
            originalValue: this.value() ?? null,
        });
    }

    /** Handle cancel */
    protected onCancel(): void {
        this.isEditing.set(false);
        this.editedValue.set(null);
        this.refocusCell();
    }

    /** Refocus the cell button for keyboard navigation */
    private refocusCell(): void {
        setTimeout(() => {
            this.cellTriggerRef()?.elementRef.nativeElement.focus();
        }, 0);
    }

    /** Handle undo */
    protected onUndo(): void {
        this.undo.emit();
    }

    /** Handle panel closed */
    protected onPanelClosed(): void {
        this.isEditing.set(false);
        this.editedValue.set(null);
        this.refocusCell();
    }

    /** Public method to close the edit panel (called after successful save) */
    closeEdit(): void {
        this.isEditing.set(false);
        this.editedValue.set(null);
        this.isSaving.set(false);
        this.refocusCell();
    }
}
