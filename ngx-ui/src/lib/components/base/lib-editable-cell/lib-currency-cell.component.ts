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
import { focusIsUnclaimed } from './lib-cell-edit-panel-registry.service';
import type { CellEditSaveEvent } from './lib-editable-cell.types';

const moneyFormatters = new Map<string, Intl.NumberFormat>();

/**
 * "$1,234.50" / "¥1,234.57" / "CA$12.00": `amount` in `currency`, en-US, always
 * two decimals, and no minus on a figure that rounds to zero. The same output
 * as `formatMoneyIn(amount, currency, { fractionDigits: 2 })` in
 * `@singularity/ngx-utils`, the shared money
 * formatting the apps use beside this cell; kept in sync by hand because this
 * lib sat below that one when it was written. Since audit LIB-14 ngx-ui
 * depends on ngx-utils, so this copy can become a call. A code `Intl` rejects prints
 * the bare number with the code, so a bad record never breaks the row.
 */
function formatCellMoney(amount: number, currency: string): string {
    // An amount that rounds to zero is "$0.00", never "-$0.00", as there.
    if (Math.round(Math.abs(amount) * 100) === 0) amount = 0;
    let f = moneyFormatters.get(currency);
    if (!f) {
        try {
            f = new Intl.NumberFormat('en-US', {
                style: 'currency',
                currency,
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
            });
        } catch {
            return `${amount.toFixed(2)} ${currency}`;
        }
        moneyFormatters.set(currency, f);
    }
    return f.format(amount);
}

/**
 * Currency editable cell component with inline editing.
 * The entire cell is the click target. When editing, the cell becomes an input.
 * The panel only contains footer action buttons (Cancel/Undo + Ok).
 *
 * Secondary content (a running balance) is projected INSIDE the button with
 * `libCellTrailing` and wraps onto its own line, so the cell stays one focus
 * target. Name it through `labelSuffix`; the aria-label hides button content.
 */
@Component({
    selector: 'lib-currency-cell',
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
            class="lib-currency-cell"
            [class.is-editing]="isEditing()"
            [class.has-override]="hasOverride()"
            [class.is-disabled]="disabled()"
            [class.is-readonly]="readonly()"
            [class.is-negative]="displayValue() < 0"
            [class.is-positive]="displayValue() > 0"
            [attr.aria-disabled]="disabled() || null"
            [attr.aria-label]="ariaLabel()"
            [class.lib-cell-has-error]="!!error()"
            [attr.aria-invalid]="error() ? 'true' : null"
            [libTooltip]="error() ?? ''"
            libTooltipPosition="above"
            (click)="onCellClick($event)"
            (keydown)="onCellKeydown($event)">
            <lib-override-indicator [show]="hasOverride()" [tooltip]="'Amount has been modified'" />
            <lib-cell-error-indicator [show]="!!error()" />

            @if (isEditing()) {
            <input
                #inputElement
                type="number"
                step="0.01"
                class="cell-input"
                [ngModel]="editedValue()"
                (ngModelChange)="onInputChange($event)"
                (keydown)="onInputKeydown($event)"
                [attr.aria-label]="'Enter amount'" />
            } @else {
            <span class="cell-value">
                {{ formattedValue() }}
            </span>
            }
            <ng-content select="[libCellTrailing]" />
        </button>

        <lib-cell-edit-panel
            #editPanel
            [origin]="cellTrigger"
            [isOpen]="isEditing()"
            [hasOverride]="hasOverride()"
            [isSaving]="isSaving()"
            [canSave]="canSave()"
            [ariaLabel]="'Edit amount'"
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
            /* The element, not :host: under ViewEncapsulation.None Angular
               emits :host verbatim and it matches nothing (audit LIB-28;
               scripts/lint-dead-host.mjs). Contents, so the button is the
               box that fills the grid td. */
            lib-currency-cell {
                display: contents;
            }

            .lib-currency-cell {
                /* Reset button defaults */
                appearance: none;
                border: none;
                background: transparent;
                font: inherit;
                color: inherit;
                text-align: inherit;

                /* Cell layout */
                position: relative;
                display: flex;
                align-items: center;
                justify-content: flex-start;
                width: 100%;
                height: 100%;
                /* max(<px>, <px/16 rem>) (styles/_tokens.scss): the cell grows
                   with --lib-ui-scale, never below today's size in material's
                   87.5% root. All four editable cells share this padding so
                   a row stays aligned at every scale. */
                padding: max(8px, 0.5rem) max(12px, 0.75rem);
                cursor: pointer;
                transition: background-color var(--ui-motion-state);
                font-variant-numeric: tabular-nums;
                box-sizing: border-box;

                &.is-readonly {
                    cursor: default;
                }

                &:hover:not(.is-disabled):not(.is-editing):not(.is-readonly) {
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

                /* aria-disabled, not native disabled: a disabled button
                   swallows clicks, and this button is the whole cell — a
                   click on it must still reach the row to select it. */
                &.is-disabled {
                    cursor: default;

                    > :not([libCellTrailing]) {
                        opacity: 0.6;
                    }
                }

                /* Trailing content (e.g. a running balance) takes its own
                   line under the amount, inside the button, so the cell is
                   one focus target with one outline. */
                &:has(> [libCellTrailing]) {
                    flex-wrap: wrap;
                    align-content: center;

                    > [libCellTrailing] {
                        flex-basis: 100%;
                    }

                    .cell-input {
                        height: auto;
                    }
                }

                &.is-negative .cell-value {
                    color: var(--ui-error, #f44336);
                }

                &.is-positive .cell-value {
                    color: var(--ui-success, #4caf50);
                }

                &.has-override .cell-value {
                    font-weight: 500;
                }

                .cell-value {
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }

                .cell-input {
                    width: 100%;
                    height: 100%;
                    border: none;
                    background: transparent;
                    font: inherit;
                    font-variant-numeric: tabular-nums;
                    text-align: left;
                    color: inherit;
                    outline: none;
                    padding: 0;

                    /* Hide spinner buttons */
                    &::-webkit-outer-spin-button,
                    &::-webkit-inner-spin-button {
                        -webkit-appearance: none;
                        margin: 0;
                    }
                    -moz-appearance: textfield;
                }
            }
        `,
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        class: 'lib-currency-cell-host',
    },
})
export class LibCurrencyCellComponent {
    /** The current value to display (may be override or original) */
    value = input.required<number>();

    /** The original value (before any override) - pass only when override exists */
    originalValue = input<number | null>(null);

    /** Whether there is an override (explicit signal from parent) */
    // eslint-disable-next-line @angular-eslint/no-input-rename
    hasOverrideInput = input<boolean>(false, { alias: 'hasOverride' });

    /** Currency code (default: USD) */
    currencyCode = input<string>('USD');

    /** Appended to the accessible name — what projected trailing content says. */
    labelSuffix = input<string>('');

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
     * affordance), never opens the editor, still emits `rowClick` on click.
     */
    readonly = input<boolean>(false);

    /** Whether a save operation is in progress */
    isSaving = model<boolean>(false);

    /** Emitted when save is clicked */
    save = output<CellEditSaveEvent<number>>();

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
    editedValue = signal<number | null>(null);

    /** Whether there is an override - use explicit input or fallback to originalValue check */
    hasOverride = computed(() => {
        const hasOverrideInput = this.hasOverrideInput();
        const original = this.originalValue();
        return hasOverrideInput || original !== null;
    });

    /** The value to display */
    displayValue = computed(() => this.value());

    /** The value as the cell prints it: "$1,234.50", "-$45.10". */
    formattedValue = computed(() => formatCellMoney(this.displayValue(), this.currencyCode()));

    /** Currency symbol for display */
    currencySymbol = computed(() => {
        const code = this.currencyCode();
        try {
            return (
                new Intl.NumberFormat('en-US', {
                    style: 'currency',
                    currency: code,
                    currencyDisplay: 'narrowSymbol',
                })
                    .formatToParts(0)
                    .find(p => p.type === 'currency')?.value ?? code
            );
        } catch {
            return code;
        }
    });

    /** ARIA label for the cell */
    ariaLabel = computed(() => {
        const val = this.displayValue();
        const code = this.currencyCode();
        const formatted = formatCellMoney(Math.abs(val), code);
        const suffix = this.labelSuffix() ? `, ${this.labelSuffix()}` : '';
        const base = `Amount: ${formatted}${suffix}${this.hasOverride() ? ' (modified)' : ''}`;
        return this.readonly() || this.disabled() ? base : `${base}. Click to edit.`;
    });

    /** Whether the current value can be saved */
    canSave = computed(() => {
        const edited = this.editedValue();
        return edited !== null && !isNaN(edited) && edited !== this.value();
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
                }, 0);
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

        // Readonly and disabled: never open the editor; let the click bubble
        // so host tables can handle native row selection.
        if (this.readonly() || this.disabled()) return;

        event.stopPropagation();
        if (!this.isEditing()) {
            this.startEdit();
        }
    }

    /** Handle cell keydown */
    protected onCellKeydown(event: KeyboardEvent): void {
        if (this.disabled() || this.readonly()) return;

        if (!this.isEditing() && (event.key === 'Enter' || event.key === ' ')) {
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

    /** Handle input change */
    protected onInputChange(value: number | null): void {
        this.editedValue.set(value);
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
        // Arrow keys work normally within the input (up/down for number increment)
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
        const edited = this.editedValue();
        if (edited === null || isNaN(edited) || this.isSaving()) return;

        this.save.emit({
            value: edited,
            originalValue: this.value(),
        });
    }

    /** Handle cancel */
    protected onCancel(): void {
        this.isEditing.set(false);
        this.editedValue.set(null);
        this.refocusCell();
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

    /**
     * Refocus the cell button for keyboard navigation — unless focus has
     * already gone somewhere else (a press on another row closed this
     * editor), which must not be pulled back.
     */
    private refocusCell(): void {
        setTimeout(() => {
            const trigger = this.cellTriggerRef()?.elementRef.nativeElement as
                | HTMLElement
                | undefined;
            if (!trigger || !focusIsUnclaimed(trigger)) return;
            trigger.focus();
        }, 0);
    }

    /** Public method to close the edit panel (called after successful save) */
    closeEdit(): void {
        this.isEditing.set(false);
        this.editedValue.set(null);
        this.isSaving.set(false);
        this.refocusCell();
    }
}
