import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { describe, it, expect } from 'vitest';
import { LibCheckboxComponent } from './lib-checkbox.component';

@Component({
    standalone: true,
    imports: [ReactiveFormsModule, LibCheckboxComponent],
    template: `<lib-checkbox [formControl]="ctrl">Accept</lib-checkbox>`,
})
class HostComponent {
    ctrl = new FormControl(false);
}

describe('LibCheckboxComponent', () => {
    const setup = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        return {
            fixture,
            input: () => fixture.nativeElement.querySelector('input[type=checkbox]') as HTMLInputElement,
        };
    };

    it('reflects the form control value into the native input', () => {
        const { fixture, input } = setup();
        expect(input().checked).toBe(false);
        fixture.componentInstance.ctrl.setValue(true);
        fixture.detectChanges();
        expect(input().checked).toBe(true);
    });

    it('writes user toggles back to the form control', () => {
        const { fixture, input } = setup();
        input().checked = true;
        input().dispatchEvent(new Event('change'));
        fixture.detectChanges();
        expect(fixture.componentInstance.ctrl.value).toBe(true);
    });

    it('disables the native input when the control is disabled', () => {
        const { fixture, input } = setup();
        fixture.componentInstance.ctrl.disable();
        fixture.detectChanges();
        expect(input().disabled).toBe(true);
    });
});
