import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { describe, it, expect } from 'vitest';
import { LibNumberFormatDirective } from './lib-number-format.directive';

@Component({
    standalone: true,
    imports: [ReactiveFormsModule, LibNumberFormatDirective],
    template: `
        <input
            type="number"
            [formControl]="ctrl"
            libNumberFormat
            [decimals]="decimals()"
            [persistent]="persistent()"
        />
    `,
})
class HostComponent {
    ctrl = new FormControl<number | null>(123.456789);
    decimals = signal(2);
    persistent = signal(true);
}

describe('LibNumberFormatDirective', () => {
    it('rounds the form control value to the configured decimals on init (persistent=true default)', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();

        expect(fixture.componentInstance.ctrl.value).toBe(123.46);
    });

    it('rounds to integer when decimals=0', () => {
        @Component({
            standalone: true,
            imports: [ReactiveFormsModule, LibNumberFormatDirective],
            template: `<input type="number" [formControl]="ctrl" libNumberFormat [decimals]="0" />`,
        })
        class IntHost {
            ctrl = new FormControl<number | null>(123.7);
        }

        TestBed.configureTestingModule({ imports: [IntHost] });
        const fixture = TestBed.createComponent(IntHost);
        fixture.detectChanges();

        expect(fixture.componentInstance.ctrl.value).toBe(124);
    });

    it('with persistent=false, only updates the input display, not the form value', () => {
        @Component({
            standalone: true,
            imports: [ReactiveFormsModule, LibNumberFormatDirective],
            template: `
                <input
                    type="number"
                    [formControl]="ctrl"
                    libNumberFormat
                    [decimals]="2"
                    [persistent]="false"
                />
            `,
        })
        class NonPersistentHost {
            ctrl = new FormControl<number | null>(123.456789);
        }

        TestBed.configureTestingModule({ imports: [NonPersistentHost] });
        const fixture = TestBed.createComponent(NonPersistentHost);
        fixture.detectChanges();

        const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
        // The input's display reflects the rounded value
        expect(input.value).toBe('123.46');
        // But the form control retains the original (non-rounded) value
        expect(fixture.componentInstance.ctrl.value).toBe(123.456789);
    });
});
