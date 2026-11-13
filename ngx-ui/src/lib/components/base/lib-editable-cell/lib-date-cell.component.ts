import { formatDate } from '@angular/common';
import {
    afterRenderEffect,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    type ElementRef,
    inject,
    input,
    LOCALE_ID,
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
import { LibCellErrorIndicatorComponent } from './lib-cell-error-indicator.component';
import { LibToolTipDirective } from '../lib-tooltip/lib-tooltip.directive';
import type { CellEditSaveEvent } from './lib-editable-cell.types';
import { parseDateOnly, toDateOnly } from '../../../dates/date-only';
import {
    type CellEditPanelHandle,
    LibCellEditPanelRegistry,
} from './lib-cell-edit-panel-registry.service';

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
        FormsModule,
        LibBtnDirective,
        LibDatepickerComponent,
        LibDatepickerInputDirective,
        LibIconComponent,
        LibTranslatePipe,
        LibBtnDirective,
        LibOverrideIndicatorComponent,
        LibCellErrorIndicatorComponent,
        LibToolTipDirective,
    ],
    template: `
        <button
            #cellButton
            type="button"
            class="lib-date-cell"
            [class.is-editing]="isEditing()"
            [class.has-override]="hasOverride()"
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
            <lib-override-indicator
                [show]="hasOverride()"
                [tooltip]="'lib_date_cell.modified_tooltip' | translate" />
            <lib-cell-error-indicator [show]="!!error()" />
            <span class="cell-value">
                {{ displayText() }}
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
                    [hasBackdrop]="false"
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
            /* The element, not :host: under ViewEncapsulation.None Angular
               emits :host verbatim and it matches nothing (audit LIB-28;
               scripts/lint-dead-host.mjs). Contents, so the button is the
               box that fills the grid td. */
            lib-date-cell {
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
                   click on it must still reach the row to select it. */
                &.is-disabled {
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
     * Why the last save of this cell failed; null when it did not. Marks the
     * cell invalid (icon, outline, `aria-invalid`) and puts the text in its
     * tooltip, which shows on hover and focus and is the button's accessible
     * description. The host owns it: set it when a save fails, clear it on
     * the next attempt.
     */
    error = input<string | null>(null);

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

    /** The cell's button — the picker's anchor cell */
    private cellButton = viewChild<ElementRef<HTMLButtonElement>>('cellButton');

    /** Tracks the single open cell editor across the table */
    private registry = inject(LibCellEditPanelRegistry);

    /**
     * The open picker, as the registry sees it: opening another cell's editor,
     * a press outside the cell and its popup, or the grid selecting another
     * row closes it — discarding the pending date, as Cancel does.
     */
    private readonly editorHandle: CellEditPanelHandle = {
        originElement: () => this.cellButton()?.nativeElement ?? null,
        contains: node =>
            !!this.cellButton()?.nativeElement.contains(node) ||
            !!this.inputElement()?.nativeElement.contains(node) ||
            !!this.picker()?.overlayElement()?.contains(node),
        dismiss: () => this.picker()?.close(false),
    };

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

    /** The locale the date is formatted in (the app's, as DatePipe's). */
    private readonly locale = inject(LOCALE_ID);

    /** The date as the cell shows it, in `dateFormat`; empty when none. */
    displayText = computed(() => {
        const date = this.displayValue();
        return date ? formatDate(date, this.dateFormat(), this.locale) : '';
    });

    /**
     * ARIA label for the cell: "Date: " and then the date exactly as the
     * cell shows it (`displayText`). WCAG 2.5.3, label in name (axe
     * label-content-name-mismatch): a speech user says what they see
     * ("click Nov 13, 2026"), so the visible text has to be part of the
     * name. Spelling the month out ("November 13, 2026") broke that.
     */
    ariaLabel = computed(() => {
        const base = `Date: ${this.displayText() || 'No date'}${this.hasOverride() ? ' (modified)' : ''}`;
        return this.readonly() || this.disabled() ? base : `${base}. Click to edit.`;
    });

    constructor() {
        inject(DestroyRef).onDestroy(() => this.registry.closed(this.editorHandle));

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

        // Readonly and disabled: never open the picker; let the click bubble
        // so host tables can handle native row selection.
        if (this.readonly() || this.disabled()) return;

        event.stopPropagation();
        this.openPicker();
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
        this.registry.opened(this.editorHandle);
    }

    /** Handle picker closed */
    protected onPickerClosed(): void {
        this.isEditing.set(false);
        this.registry.closed(this.editorHandle);
    }

    /** Handle undo */
    protected onUndo(): void {
        this.picker()?.close();
        this.undo.emit();
    }

    /** Convert value to Date object (a `YYYY-MM-DD` string is a local midnight) */
    private toDate(value: string | Date | null | undefined): Date | null {
        if (!value) return null;
        if (value instanceof Date) return value;
        return parseDateOnly(value);
    }

    /**
     * Convert value to YYYY-MM-DD. A Date is read in local time, the day the
     * user picked: through UTC, a pick east of Greenwich saved the day before.
     */
    private toDateString(value: string | Date | null | undefined): string {
        if (!value) return '';
        if (typeof value === 'string') {
            // Already a string, assume YYYY-MM-DD format
            return value.split('T')[0];
        }
        return toDateOnly(value);
    }

    /** Public method to close the edit (called after successful save) */
    closeEdit(): void {
        this.picker()?.close();
        this.isEditing.set(false);
        this.isSaving.set(false);
    }
}
