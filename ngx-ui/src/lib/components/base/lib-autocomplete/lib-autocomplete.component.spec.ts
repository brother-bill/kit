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
});
