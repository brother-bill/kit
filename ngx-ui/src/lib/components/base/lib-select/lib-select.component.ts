import type { ComponentRef } from '@angular/core';
import { Component, ChangeDetectionStrategy } from '@angular/core';
import { NG_VALUE_ACCESSOR } from '@angular/forms';
import { MatFormFieldControl } from '@angular/material/form-field';
import { ComponentPortal } from '@angular/cdk/portal';
import { ActiveDescendantKeyManager } from '@angular/cdk/a11y';
import type { SelectOption } from './lib-select-base.component';
import { LibSelectBase, SelectOptionWrapper } from './lib-select-base.component';
import { LibSelectPanelComponent } from './lib-select-panel.component';

@Component({
    selector: 'lib-select',
    standalone: true,
    template: `
        <span
            #trigger
            role="combobox"
            [attr.aria-expanded]="isOpen()"
            [attr.aria-haspopup]="getAriaRole()"
            [attr.aria-controls]="overlayId"
            [attr.aria-activedescendant]="activeDescendant()"
            [attr.aria-disabled]="disabled"
            [attr.aria-required]="required"
            [attr.aria-invalid]="errorState"
            [tabindex]="disabled ? -1 : 0"
            (click)="onTriggerClick($event)"
            (keydown)="onTriggerKeydown($event)"
            class="lib-select-value">
            {{ displayValue() || placeholder }}
        </span>
    `,
    styleUrls: ['./lib-select.component.scss'],
    providers: [
        {
            provide: NG_VALUE_ACCESSOR,
            useExisting: LibSelectComponent,
            multi: true,
        },
        {
            provide: MatFormFieldControl,
            useExisting: LibSelectComponent,
        },
    ],
    host: {
        '[attr.aria-describedby]': 'describedBy',
        '[class.lib-select-floating]': 'shouldLabelFloat',
        '[class.lib-select-disabled]': 'disabled',
        '[class.lib-select-invalid]': 'errorState',
        '[class.lib-select-focused]': 'focused',
    },
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LibSelectComponent<T = unknown> extends LibSelectBase<T, SelectOption<T>> {
    override readonly controlType = 'lib-select';

    private keyManager?: ActiveDescendantKeyManager<SelectOptionWrapper<T>>;
    private optionWrappers: SelectOptionWrapper<T>[] = [];
    private panelRef?: ComponentRef<LibSelectPanelComponent<T>>;

    protected override getDisplayValue(value: T | null): string {
        if (value == null) return '';
        const option = this.options().find(opt => opt.value === value);
        return option?.label ?? '';
    }

    protected override createOverlayContent(): void {
        if (!this.overlayRef) return;

        const portal = new ComponentPortal<LibSelectPanelComponent<T>>(LibSelectPanelComponent);
        this.panelRef = this.overlayRef.attach(portal);

        this.panelRef.setInput('options', this.options());
        this.panelRef.setInput('value', this.value);
        this.panelRef.setInput('overlayId', this.overlayId);
        this.panelRef.setInput('activeDescendantId', this.activeDescendant());

        this.panelRef.instance.selectionChange.subscribe((option: SelectOption<T>) => {
            this.handleSelection(option);
        });

        // Create option wrappers for key manager (include disabled options for accessibility)
        this.optionWrappers = this.options().map(opt => new SelectOptionWrapper(opt));

        // Initialize ActiveDescendantKeyManager
        this.keyManager = new ActiveDescendantKeyManager(this.optionWrappers)
            .withWrap()
            .withHomeAndEnd()
            .withTypeAhead();

        // Subscribe to key manager changes to update aria-activedescendant
        this.keyManager.change.subscribe(() => {
            const activeItem = this.keyManager?.activeItem;
            if (activeItem) {
                this.activeDescendant.set(activeItem.option.id);
                this.panelRef?.setInput('activeDescendantId', activeItem.option.id);
                this.scrollToOption(activeItem.option.id);
            }
        });

        // Set initial active item based on current value or first option
        const currentOption = this.options().find(opt => opt.value === this.value);
        if (currentOption) {
            const wrapperIndex = this.optionWrappers.findIndex(
                w => w.option.id === currentOption.id,
            );
            if (wrapperIndex >= 0) {
                this.keyManager.setActiveItem(wrapperIndex);
                this.activeDescendant.set(currentOption.id);
                this.panelRef.setInput('activeDescendantId', currentOption.id);
            }
        } else if (this.optionWrappers.length > 0) {
            // Set to first option (even if disabled, for accessibility)
            this.keyManager.setActiveItem(0);
            this.activeDescendant.set(this.optionWrappers[0].option.id);
            this.panelRef.setInput('activeDescendantId', this.optionWrappers[0].option.id);
        }
    }

    protected override getAriaRole(): 'listbox' {
        return 'listbox';
    }

    protected handleSelection(option: SelectOption<T>): void {
        if (!option.disabled) {
            this.selectValue(option.value);
        }
    }

    onTriggerClick(event: MouseEvent): void {
        event.stopPropagation();
        if (!this.disabled) {
            this.toggle();
        }
    }

    onTriggerKeydown(event: KeyboardEvent): void {
        const key = event.key;

        // Open on Arrow Down/Up if closed
        if (!this.isOpen() && (key === 'ArrowDown' || key === 'ArrowUp')) {
            event.preventDefault();
            this.open();
            return;
        }

        // Open on Enter/Space if closed
        if (!this.isOpen() && (key === 'Enter' || key === ' ')) {
            event.preventDefault();
            this.open();
            return;
        }

        // Close on Escape
        if (this.isOpen() && key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            this.close();
            return;
        }

        // Select on Enter/Space if open
        if (this.isOpen() && (key === 'Enter' || key === ' ')) {
            event.preventDefault();
            const activeItem = this.keyManager?.activeItem;
            if (activeItem) {
                this.handleSelection(activeItem.option);
            }
            return;
        }

        // Forward all other keyboard events to the key manager when open
        if (this.isOpen() && this.keyManager) {
            this.keyManager.onKeydown(event);
        }
    }

    private scrollToOption(optionId: string): void {
        if (!this.overlayRef) return;

        // Use setTimeout to ensure the DOM is updated
        setTimeout(() => {
            const optionElement = this.overlayRef?.overlayElement.querySelector(`#${optionId}`);
            if (optionElement) {
                optionElement.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            }
        }, 0);
    }
}
