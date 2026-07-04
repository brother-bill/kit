import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { describe, it, expect } from 'vitest';
import {
    LibAutocompleteComponent,
    LibAutocompleteOptionComponent,
    LibAutocompleteTriggerDirective,
    type LibAutocompleteSelectedEvent,
} from './lib-autocomplete.component';

@Component({
    standalone: true,
    imports: [
        FormsModule,
        LibAutocompleteComponent,
        LibAutocompleteOptionComponent,
        LibAutocompleteTriggerDirective,
    ],
    template: `
        <input [libAutocomplete]="auto" [(ngModel)]="q" />
        <lib-autocomplete #auto (optionSelected)="picked.push($event)">
            @for (o of options(); track o) {
            <lib-autocomplete-option [value]="o">{{ o }}</lib-autocomplete-option>
            }
        </lib-autocomplete>
    `,
})
class HostComponent {
    q = '';
    options = signal(['Alpha', 'Beta']);
    picked: LibAutocompleteSelectedEvent[] = [];
}

describe('LibAutocomplete', () => {
    const make = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
        return { fixture, input };
    };

    it('input is exposed as a combobox', () => {
        const { input } = make();
        expect(input.getAttribute('role')).toBe('combobox');
        expect(input.getAttribute('aria-expanded')).toBe('false');
    });

    it('opens a listbox panel on focus and emits the chosen option value', () => {
        const { fixture, input } = make();
        input.dispatchEvent(new Event('focus'));
        fixture.detectChanges();
        expect(input.getAttribute('aria-expanded')).toBe('true');

        const option = document.querySelector('.lib-autocomplete-option') as HTMLElement;
        expect(option).toBeTruthy();
        option.click();
        fixture.detectChanges();

        expect(fixture.componentInstance.picked.length).toBe(1);
        expect(fixture.componentInstance.picked[0].option.value).toBe('Alpha');
    });

    it('navigates with ArrowDown (aria-activedescendant) and selects with Enter', () => {
        const { fixture, input } = make();
        const keydown = (key: string) =>
            input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
        input.dispatchEvent(new Event('focus'));
        fixture.detectChanges();

        keydown('ArrowDown');
        fixture.detectChanges();
        const options = Array.from(document.querySelectorAll('.lib-autocomplete-option'));
        expect(input.getAttribute('aria-activedescendant')).toBe(options[0].id);
        keydown('ArrowDown');
        fixture.detectChanges();
        expect(input.getAttribute('aria-activedescendant')).toBe(options[1].id);

        keydown('Enter');
        fixture.detectChanges();
        expect(fixture.componentInstance.picked.length).toBe(1);
        expect(fixture.componentInstance.picked[0].option.value).toBe('Beta');
        expect(input.getAttribute('aria-expanded')).toBe('false'); // closed after select
        expect(input.value).toBe('Beta'); // committed into the input
    });

    it('closes on blur without emitting a selection', () => {
        const { fixture, input } = make();
        input.dispatchEvent(new Event('focus'));
        fixture.detectChanges();
        expect(input.getAttribute('aria-expanded')).toBe('true');
        input.dispatchEvent(new Event('blur'));
        fixture.detectChanges();
        expect(input.getAttribute('aria-expanded')).toBe('false');
        expect(fixture.componentInstance.picked.length).toBe(0);
    });
});
