import { Component, signal, type WritableSignal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { describe, it, expect } from 'vitest';
import { LibDatepickerComponent } from './lib-datepicker.component';
import { LibDatepickerInputDirective } from './lib-datepicker-input.directive';
import { LibDatepickerToggleComponent } from './lib-datepicker-toggle.component';
import { formatDate, parseDate } from './date-format';

@Component({
    standalone: true,
    imports: [
        ReactiveFormsModule,
        LibDatepickerInputDirective,
        LibDatepickerToggleComponent,
        LibDatepickerComponent,
    ],
    template: `
        <input [libDatepicker]="picker" [formControl]="date" />
        <lib-datepicker-toggle [for]="picker" />
        <lib-datepicker #picker />
    `,
})
class HostComponent {
    date = new FormControl<Date | null>(null);
    open: WritableSignal<boolean> = signal(false);
}

describe('date-format', () => {
    it('formats a Date as MM/DD/YYYY', () => {
        expect(formatDate(new Date(2026, 0, 5))).toBe('01/05/2026');
    });

    it('formats null/invalid as empty string', () => {
        expect(formatDate(null)).toBe('');
        expect(formatDate(new Date('not-a-date'))).toBe('');
    });

    it('parses MM/DD/YYYY and ISO; rejects garbage', () => {
        expect(parseDate('01/05/2026')).toEqual(new Date(2026, 0, 5));
        expect(parseDate('2026-01-05')).toEqual(new Date(2026, 0, 5));
        expect(parseDate('')).toBeNull();
        expect(parseDate('   ')).toBeNull();
    });
});

describe('LibDatepicker', () => {
    const setup = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        return fixture;
    };

    it('writeValue renders the formatted date in the input', () => {
        const fixture = setup();
        fixture.componentInstance.date.setValue(new Date(2026, 2, 14));
        fixture.detectChanges();
        const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
        expect(input.value).toBe('03/14/2026');
    });

    it('typing a valid date updates the bound control to a Date', () => {
        const fixture = setup();
        const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
        input.value = '07/04/2026';
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        expect(fixture.componentInstance.date.value).toEqual(new Date(2026, 6, 4));
    });

    it('selectDate (calendar pick) writes a Date and formats the input', () => {
        const fixture = setup();
        const dir = fixture.debugElement
            .query(de => de.name === 'input')
            .injector.get(LibDatepickerInputDirective);
        dir.selectDate(new Date(2026, 11, 25));
        fixture.detectChanges();
        expect(fixture.componentInstance.date.value).toEqual(new Date(2026, 11, 25));
        const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
        expect(input.value).toBe('12/25/2026');
    });

    it('toggle opens the popup overlay', () => {
        const fixture = setup();
        const picker = fixture.debugElement
            .query(de => de.name === 'lib-datepicker')
            .componentInstance as LibDatepickerComponent;
        expect(picker.isOpen()).toBe(false);
        const toggleBtn = fixture.nativeElement.querySelector(
            '.lib-datepicker-toggle__btn',
        ) as HTMLButtonElement;
        toggleBtn.click();
        fixture.detectChanges();
        expect(picker.isOpen()).toBe(true);
        picker.close();
    });

    it('names the popup dialog through the lib strings (audit LIB-29)', () => {
        const fixture = setup();
        const picker = fixture.debugElement
            .query(de => de.name === 'lib-datepicker')
            .componentInstance as LibDatepickerComponent;
        (fixture.nativeElement.querySelector('.lib-datepicker-toggle__btn') as HTMLButtonElement).click();
        fixture.detectChanges();
        const panel = document.querySelector('.lib-datepicker-panel') as HTMLElement;
        expect(panel.getAttribute('role')).toBe('dialog');
        expect(panel.getAttribute('aria-label')).toBe('Choose date');
        picker.close();
    });
});
