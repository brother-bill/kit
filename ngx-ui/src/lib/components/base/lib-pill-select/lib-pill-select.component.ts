import { Combobox, ComboboxInput, ComboboxPopupContainer } from '@angular/aria/combobox';
import { Listbox, Option } from '@angular/aria/listbox';
import {
    afterRenderEffect,
    ChangeDetectionStrategy,
    Component,
    computed,
    type ElementRef,
    signal,
    viewChild,
    viewChildren,
    ViewEncapsulation,
} from '@angular/core';
import { OverlayModule } from '@angular/cdk/overlay';
import { MatIconModule } from '@angular/material/icon';

/**
 * Single-select pill dropdown - Exact copy of Angular Aria Select example pattern
 */

export interface PillSelectOption {
    value: string;
    label: string;
    icon?: string;
    disabled?: boolean;
}

@Component({
    selector: 'lib-pill-select',
    standalone: true,
    imports: [
        Combobox,
        ComboboxInput,
        ComboboxPopupContainer,
        Listbox,
        Option,
        OverlayModule,
        MatIconModule,
    ],
    host: {
        'style': 'display: inline-flex; align-items: center',
    },
    templateUrl: './lib-pill-select.component.html',
    styleUrls: ['./lib-pill-select.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
})
export class LibPillSelectComponent {
    /** The combobox listbox popup. */
    listbox = viewChild<Listbox<string>>(Listbox);
    /** The options available in the listbox. */
    options = viewChildren<Option<string>>(Option);
    /** A reference to the ng aria combobox. */
    combobox = viewChild<Combobox<string>>(Combobox);
    /** A reference to the combobox input element (exposed for external grid focusTarget). */
    comboboxInputEl = viewChild<ElementRef<HTMLInputElement>>('comboboxInput');
    /** The selected values - persists across popup open/close. */
    selectedValues = signal<string[]>([]);
    /** The icon that is displayed in the combobox. */
    displayIcon = computed(() => {
        const values = this.selectedValues();
        const label = this.labels.find(label => label.value === values[0]);
        return label ? label.icon : '';
    });
    /** The string that is displayed in the combobox. */
    displayValue = computed(() => {
        const values = this.selectedValues();
        return values.length ? values[0] : 'Select a label';
    });
    /** The labels that are available for selection. */
    labels = [
        { value: 'Important', icon: 'label' },
        { value: 'Starred', icon: 'star' },
        { value: 'Work', icon: 'work' },
        { value: 'Personal', icon: 'person' },
        { value: 'To Do', icon: 'checklist' },
        { value: 'Later', icon: 'schedule' },
        { value: 'Read', icon: 'menu_book' },
        { value: 'Travel', icon: 'flight' },
    ];

    constructor() {
        afterRenderEffect(() => {
            const option = this.options().find(opt => opt.active());
            setTimeout(() => option?.element.scrollIntoView({ block: 'nearest' }), 50);
        });
        // Resets the listbox scroll position when the combobox is closed.
        afterRenderEffect(() => {
            if (!this.combobox()?.expanded()) {
                setTimeout(() => this.listbox()?.element.scrollTo(0, 0), 150);
            }
        });
    }

    /** Clears the current selection. */
    clearSelection(event: Event): void {
        event.stopPropagation();
        event.preventDefault();
        this.selectedValues.set([]);
    }

    /** Clears selection and focuses the combobox input (for grid pattern). */
    clearAndFocusInput(event: Event): void {
        event.stopPropagation();
        event.preventDefault();
        this.selectedValues.set([]);
        // Focus the input after clearing so navigation stays on this pill
        setTimeout(() => this.comboboxInputEl()?.nativeElement.focus(), 0);
    }

    /** Activates the combobox (for grid widget activation via Enter/Space). */
    activate(): void {
        // Focus the combobox input to activate it and open the popup
        this.comboboxInputEl()?.nativeElement.focus();
    }
}
