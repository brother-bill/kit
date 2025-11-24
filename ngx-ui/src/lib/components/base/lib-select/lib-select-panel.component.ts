import { Component, ChangeDetectionStrategy, input, output } from '@angular/core';
import type { SelectOption } from './lib-select-base.component';

@Component({
    selector: 'lib-select-panel',
    standalone: true,
    template: `
        <div
            [id]="overlayId()"
            role="listbox"
            [attr.aria-label]="ariaLabel()"
            class="lib-select-panel">
            @for (option of options(); track option.id) {
            <div
                [id]="option.id"
                role="option"
                [attr.aria-selected]="isSelected(option)"
                [attr.aria-disabled]="option.disabled"
                [attr.aria-label]="option.ariaLabel ?? option.label"
                [tabindex]="-1"
                [class.lib-select-option]="true"
                [class.lib-select-option-disabled]="option.disabled"
                [class.lib-select-option-selected]="isSelected(option)"
                [class.lib-select-option-active]="option.id === activeDescendantId()"
                (click)="handleClick(option)"
                (mouseenter)="handleMouseEnter(option)">
                <span class="lib-select-option-text">
                    {{ option.label }}
                </span>

                @if (isSelected(option)) {
                <span class="lib-select-option-checkmark" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                        <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
                    </svg>
                </span>
                }
            </div>
            } @if (options().length === 0) {
            <div class="lib-select-no-options" role="status">No options available</div>
            }
        </div>
    `,
    styleUrls: ['./lib-select-panel.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LibSelectPanelComponent<T = unknown> {
    options = input.required<SelectOption<T>[]>();
    value = input<T | null>(null);
    overlayId = input.required<string>();
    ariaLabel = input<string>('Select an option');
    activeDescendantId = input<string | null>(null);

    selectionChange = output<SelectOption<T>>();
    optionHover = output<SelectOption<T>>();

    isSelected(option: SelectOption<T>): boolean {
        return option.value === this.value();
    }

    handleClick(option: SelectOption<T>): void {
        if (!option.disabled) {
            this.selectionChange.emit(option);
        }
    }

    handleMouseEnter(option: SelectOption<T>): void {
        if (!option.disabled) {
            this.optionHover.emit(option);
        }
    }
}
