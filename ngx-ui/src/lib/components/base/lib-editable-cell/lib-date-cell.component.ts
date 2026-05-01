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
import { MatButtonModule } from '@angular/material/button';
import {
    MatDatepicker,
    MatDatepickerActions,
    MatDatepickerApply,
    MatDatepickerCancel,
    MatDatepickerInput,
} from '@angular/material/datepicker';
import { MatIconModule } from '@angular/material/icon';
import { TranslateModule } from '@ngx-translate/core';
import { LibBtnDirective } from '../lib-button/lib-btn.directive';
import { LibOverrideIndicatorComponent } from './lib-override-indicator.component';
import type { CellEditSaveEvent } from './lib-editable-cell.types';

/**
 * Date editable cell component using mat-datepicker.
 *
 * Features:
 * - Displays formatted date
 * - Shows override indicator when value differs from original
 * - Opens mat-datepicker on click/Enter/Space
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
        MatButtonModule,
        MatDatepicker,
        MatDatepickerActions,
        MatDatepickerApply,
        MatDatepickerCancel,
        MatDatepickerInput,
        MatIconModule,
        TranslateModule,
        LibBtnDirective,
        LibOverrideIndicatorComponent,
    ],
    template: `
        <button
            type="button"
            class="lib-date-cell"
            [class.is-editing]="isEditing()"
            [class.has-override]="hasOverride()"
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

            <!-- Hidden input with datepicker - positioned inside cell for proper popup placement -->
            <div class="date-input-wrapper">
                <input
                    #inputElement
                    matInput
                    [matDatepicker]="picker"
                    [ngModel]="editedDate()"
                    (ngModelChange)="onDateChange($event)"
                    [attr.aria-label]="'lib_date_cell.select_date_aria' | translate"
                    class="hidden-date-input" />
                <mat-datepicker #picker (opened)="onPickerOpened()" (closed)="onPickerClosed()">
                    <mat-datepicker-actions>
                        @if (hasOverride()) {
                        <button
                            mat-button
                            libBtn="tertiary"
                            type="button"
                            class="undo-btn"
                            (click)="onUndo()">
                            <mat-icon>undo</mat-icon>
                            {{ 'common.undo' | translate }}
                        </button>
                        }
                        <button mat-button libBtn="tertiary" matDatepickerCancel>
                            {{ 'common.cancel' | translate }}
                        </button>
                        <button mat-button libBtn="primary" matDatepickerApply>
                            {{ 'common.ok' | translate }}
                        </button>
                    </mat-datepicker-actions>
                </mat-datepicker>
            </div>
        </button>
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

                &:hover:not(:disabled) {
                    background-color: color-mix(
                        in srgb,
                        var(--mat-sys-primary, #6750a4) 8%,
                        transparent
                    );
                }

                &:focus-visible {
                    outline: 2px solid var(--mat-sys-primary, #6750a4);
                    outline-offset: -2px;
                }

                &.is-editing {
                    background-color: color-mix(
                        in srgb,
                        var(--mat-sys-primary, #6750a4) 12%,
                        transparent
                    );
                    outline: 2px solid var(--mat-sys-primary, #6750a4);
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

            /* Style the undo button in datepicker actions */
            .mat-datepicker-actions {
                .undo-btn {
                    margin-right: auto;
                }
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
    picker = viewChild<MatDatepicker<Date>>('picker');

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
        return `Date: ${formatted}${this.hasOverride() ? ' (modified)' : ''}. Click to edit.`;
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

        event.stopPropagation();
        if (!this.disabled()) {
            this.openPicker();
        }
    }

    /** Handle cell keydown */
    protected onCellKeydown(event: KeyboardEvent): void {
        if (this.disabled()) return;

        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            event.stopPropagation();
            this.openPicker();
        }
    }

    /** Open the datepicker */
    private openPicker(): void {
        if (this.isEditing() || this.disabled()) return;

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

            // Emit save when date is applied (matDatepickerApply handles the close)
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
