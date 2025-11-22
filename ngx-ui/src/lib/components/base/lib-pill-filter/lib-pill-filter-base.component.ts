import {
    Component,
    ChangeDetectionStrategy,
    input,
    output,
    ViewEncapsulation,
    ViewChild,
    ElementRef,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule, MatMenu } from '@angular/material/menu';

/**
 * Base pill filter component that provides consistent button structure
 * for all filter variants (search, select, etc.).
 *
 * Acts like a select form field with:
 * - Default unselected state
 * - Shows selected options when selected
 * - Consistent clear button to reset
 *
 * Usage:
 * ```html
 * <lib-pill-filter-base
 *   icon="category"
 *   [label]="displayLabel()"
 *   [hasSelection]="hasSelection()"
 *   [disabled]="disabled()"
 *   (triggerClick)="onTriggerClick()"
 *   (cleared)="onClear()">
 * </lib-pill-filter-base>
 * ```
 */
@Component({
    selector: 'lib-pill-filter-base',
    standalone: true,
    imports: [
        CommonModule,
        MatButtonModule,
        MatIconModule,
        MatDividerModule,
        MatMenuModule,
    ],
    template: `
        <div
            class="lib-pill-filter-trigger-group"
            [class.has-selection]="hasSelection()">
            <!-- Main trigger button -->
            <button
                #triggerButton
                type="button"
                [matButton]="hasSelection() ? 'text' : 'outlined'"
                class="lib-pill-filter-trigger"
                [disabled]="disabled()"
                [matMenuTriggerFor]="menu()"
                (click)="onTriggerClick()"
                [attr.aria-label]="
                    hasSelection()
                        ? label() + ' filter applied'
                        : label() + ' filter'
                ">
                <mat-icon inline>{{ icon() }}</mat-icon>
                <span>{{ label() }}</span>
                <mat-icon inline iconPositionEnd class="arrow-dropdown"
                    >arrow_drop_down</mat-icon
                >
            </button>

            <!-- Vertical divider + Clear button -->
            @if (hasSelection() && showClearButton()) {
            <mat-divider [vertical]="true"></mat-divider>
            <button
                type="button"
                class="lib-pill-filter-clear-btn"
                (click)="onClearClick($event)"
                [disabled]="disabled()"
                [attr.aria-label]="'Clear ' + label() + ' filter'">
                <span class="lib-pill-clear-icon-wrapper">
                    <mat-icon inline>close</mat-icon>
                </span>
            </button>
            }
        </div>
    `,
    styleUrl: './lib-pill-filter-base.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
})
export class LibPillFilterBaseComponent {
    /**
     * Icon to display (Material icon name)
     */
    icon = input.required<string>();

    /**
     * Label text to display
     */
    label = input.required<string>();

    /**
     * Whether any items are selected
     */
    hasSelection = input<boolean>(false);

    /**
     * Whether the filter is disabled
     */
    disabled = input<boolean>(false);

    /**
     * Whether to show the clear button when items are selected
     */
    showClearButton = input<boolean>(true);

    /**
     * Optional menu to attach to the trigger button
     * If provided, the button will open this menu when clicked
     */
    menu = input<MatMenu | null>(null);

    /**
     * Emitted when the trigger button is clicked
     */
    triggerClick = output<void>();

    /**
     * Emitted when the clear button is clicked
     */
    cleared = output<void>();

    /**
     * Reference to the trigger button element - exposed for use by parent components
     * that need to attach directives (e.g., MatMenuTrigger) to this button
     */
    @ViewChild('triggerButton', { read: ElementRef })
    triggerButtonElement?: ElementRef<HTMLButtonElement>;

    /**
     * Handle trigger button click
     */
    protected onTriggerClick(): void {
        this.triggerClick.emit();
    }

    /**
     * Handle clear button click
     */
    protected onClearClick(event: Event): void {
        event.stopPropagation();
        event.preventDefault();
        this.cleared.emit();
    }
}
