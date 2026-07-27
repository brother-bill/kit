import { DatePipe } from '@angular/common';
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
import { LibDatepickerComponent } from '../lib-datepicker/lib-datepicker.component';
import { LibDatepickerInputDirective } from '../lib-datepicker/lib-datepicker-input.directive';
import { LibIconComponent } from '../lib-icon/lib-icon.component';
import { LibTranslatePipe } from '../../../providers/lib-translate.pipe';
import { LibBtnDirective } from '../lib-button/lib-btn.directive';
import { LibOverrideIndicatorComponent } from './lib-override-indicator.component';
import type { CellEditSaveEvent } from './lib-editable-cell.types';

/**
 * Date editable cell component using lib-datepicker (actions mode).
 *
 * Features:
 * - Displays formatted date
 * - Shows override indicator when value differs from original
 * - Opens lib-datepicker on click/Enter/Space
 * - Uses datepicker actions for Cancel/Apply buttons
 *
 * Usage:
 * ```html
 * <lib-date-cell
 *   [value]="transaction.date"
 *   [originalValue]="transaction.original_date"
 *   [disabled]="isUpcoming"
 *   (save)="onSaveDate($event)"
 *   (undo)="onUndoDate()" />
 * ```
 */
@Component({
    selector: 'lib-date-cell',
    imports: [
        DatePipe,
        FormsModule,
        LibBtnDirective,
        LibDatepickerComponent,
        LibDatepickerInputDirective,
        LibIconComponent,
        LibTranslatePipe,
        LibBtnDirective,
        LibOverrideIndicatorComponent,
    ],
    template: `
        <button
            type="button"
            class="lib-date-cell"
            [class.is-editing]="isEditing()"
            [class.has-override]="hasOverride()"
            [class.is-readonly]="readonly()"
            [disabled]="disabled()"
            [attr.aria-label]="ariaLabel()"
            (click)="onCellClick($event)"
            (keydown)="onCellKeydown($event)">
            <lib-override-indicator
                [show]="hasOverride()"
                [tooltip]="'lib_date_cell.modified_tooltip' | translate" />
            <span class="cell-value">
                {{ displayValue() | date : dateFormat() }}
            </span>
        </button>

        <!-- Datepicker control — sibling of (not nested in) the trigger button, so we
             don't place interactive elements inside a <button> (WCAG/axe nested-interactive).
             The CDK overlay anchors to the input element, so popup placement is unaffected. -->
        <div class="date-input-wrapper">
                <input
                    #inputElement
                    [libDatepicker]="picker"
                    [ngModel]="editedDate()"
                    (ngModelChange)="onDateChange($event)"
                    [attr.aria-label]="'lib_date_cell.select_date_aria' | translate"
                    class="hidden-date-input" />
                <lib-datepicker
                    #picker
                    withActions
                    (opened)="onPickerOpened()"
                    (closed)="onPickerClosed()">
                    @if (hasOverride()) {
                    <button appearance="text"
                        libBtn="tertiary"
                        type="button"
                        class="undo-btn"
                        (click)="onUndo()">
                        <lib-icon name="undo" />
                        {{ 'common.undo' | translate }}
                    </button>
                    }
                    <button appearance="text" libBtn="tertiary" type="button" (click)="picker.cancel()">
                        {{ 'common.cancel' | translate }}
                    </button>
                    <button appearance="text" libBtn="primary" type="button" (click)="picker.applyPending()">
                        {{ 'common.ok' | translate }}
                    </button>
                </lib-datepicker>
            </div>
    `,
    styles: [
        `
            :host {
                display: contents;
            }

            .lib-date-cell {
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
                /* Fill entire td (td has no padding when containing editable cell) */
                width: 100%;
                height: 100%;
                padding: 8px 12px;
                cursor: pointer;
                transition: background-color 0.15s ease;
                box-sizing: border-box;

                &.is-readonly {
                    cursor: default;
                }

                &:hover:not(:disabled):not(.is-readonly) {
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

                &:disabled {
                    cursor: default;
                    opacity: 0.6;
                }

                &.has-override .cell-value {
                    font-weight: 500;
                }

                .cell-value {
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
            }

            /* Hidden input wrapper positioned at bottom of cell for datepicker positioning */
            .date-input-wrapper {
                position: absolute;
                bottom: 0;
                left: 0;
                width: 100%;
                height: 1px;
                overflow: visible;
                pointer-events: none;
            }

            /* Visually hidden but accessible input */
            .hidden-date-input {
                position: absolute;
                width: 1px;
                height: 1px;
                padding: 0;
                margin: -1px;
                overflow: hidden;
                clip: rect(0, 0, 0, 0);
                white-space: nowrap;
                border: 0;
            }

            /* Push the undo button to the start of the datepicker actions row */
            .undo-btn {
                margin-right: auto;
            }
        `,
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        class: 'lib-date-cell-host',
    },
})
export class LibDateCellComponent {
    /** The current value to display (YYYY-MM-DD string or Date) */
    value = input.required<string | Date>();

    /** The original value (before any override) */
    originalValue = input<string | Date | null>(null);

    /** Date format for display */
    dateFormat = input<string>('MMM d, y');

    /** Whether the cell is disabled (e.g., for upcoming transactions) */
    disabled = input<boolean>(false);

    /**
     * Display-only mode: full enabled visuals (no dim, no hover edit
     * affordance), never opens the picker, still emits `rowClick` on click.
     */
    readonly = input<boolean>(false);

    /** Whether a save operation is in progress */
    isSaving = model<boolean>(false);

    /** Emitted when date is applied */
    save = output<CellEditSaveEvent<string>>();

    /** Emitted when undo is clicked (reset override) */
    undo = output<void>();

    /** Emitted when the cell is clicked (for row selection) */
    rowClick = output<void>();

    /** Reference to the input element */
    inputElement = viewChild<ElementRef<HTMLInputElement>>('inputElement');

    /** Reference to the datepicker */
    picker = viewChild<LibDatepickerComponent>('picker');

    /** Whether the cell is in edit mode */
    isEditing = signal(false);

    /** The date being edited */
    editedDate = signal<Date | null>(null);

    /** Track if picker was just opened programmatically */
    private pickerOpenedProgrammatically = false;

    /** Whether there is an override (value differs from original) */
    hasOverride = computed(() => {
        const original = this.originalValue();
        if (original === null) return false;

        const currentDate = this.toDateString(this.value());
        const originalDate = this.toDateString(original);
        return currentDate !== originalDate;
    });

    /** The value to display as Date */
    displayValue = computed(() => {
        const val = this.value();
        return this.toDate(val);
    });

    /** ARIA label for the cell */
    ariaLabel = computed(() => {
        const date = this.displayValue();
        const formatted = date
            ? new Intl.DateTimeFormat('en-US', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
              }).format(date)
            : 'No date';
        const base = `Date: ${formatted}${this.hasOverride() ? ' (modified)' : ''}`;
        return this.readonly() ? base : `${base}. Click to edit.`;
    });

    constructor() {
        // Update edited date when value changes
        afterRenderEffect(() => {
            const val = this.value();
            this.editedDate.set(this.toDate(val));
        });
    }

    /** Handle cell click */
    protected onCellClick(event: MouseEvent): void {
        // With modifier keys, let the event bubble up for range/toggle selection
        if (event.shiftKey || event.ctrlKey || event.metaKey) {
            return; // Let event bubble up for row selection
        }

        // Without modifiers, emit rowClick to select just this row, then open picker
        this.rowClick.emit();

        // Readonly: never open the picker; let the click bubble so host
        // tables can handle native row selection.
        if (this.readonly()) return;

        event.stopPropagation();
        if (!this.disabled()) {
            this.openPicker();
        }
    }

    /** Handle cell keydown */
    protected onCellKeydown(event: KeyboardEvent): void {
        if (this.disabled() || this.readonly()) return;

        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            event.stopPropagation();
            this.openPicker();
        }
    }

    /** Open the datepicker */
    private openPicker(): void {
        if (this.isEditing() || this.disabled() || this.readonly()) return;

        this.editedDate.set(this.toDate(this.value()));
        this.isEditing.set(true);
        this.pickerOpenedProgrammatically = true;

        // Open the picker after a short delay to ensure the input is visible
        setTimeout(() => {
            this.picker()?.open();
        }, 0);
    }

    /** Handle date change from picker */
    protected onDateChange(date: Date | null): void {
        if (date) {
            this.editedDate.set(date);

            // Emit save when date is applied (applyPending commits + closes)
            const dateStr = this.toDateString(date);
            if (dateStr !== this.toDateString(this.value())) {
                this.save.emit({
                    value: dateStr,
                    originalValue: this.toDateString(this.value()),
                });
            }
        }
    }

    /** Handle picker opened */
    protected onPickerOpened(): void {
        this.pickerOpenedProgrammatically = false;
    }

    /** Handle picker closed */
    protected onPickerClosed(): void {
        this.isEditing.set(false);
    }

    /** Handle undo */
    protected onUndo(): void {
        this.picker()?.close();
        this.undo.emit();
    }

    /** Convert value to Date object */
    private toDate(value: string | Date | null | undefined): Date | null {
        if (!value) return null;
        if (value instanceof Date) return value;
        // Parse YYYY-MM-DD string
        const date = new Date(value + 'T00:00:00');
        return isNaN(date.getTime()) ? null : date;
    }

    /** Convert value to YYYY-MM-DD string */
    private toDateString(value: string | Date | null | undefined): string {
        if (!value) return '';
        if (typeof value === 'string') {
            // Already a string, assume YYYY-MM-DD format
            return value.split('T')[0];
        }
        // Convert Date to YYYY-MM-DD
        return value.toISOString().split('T')[0];
    }

    /** Public method to close the edit (called after successful save) */
    closeEdit(): void {
        this.picker()?.close();
        this.isEditing.set(false);
        this.isSaving.set(false);
    }
}
