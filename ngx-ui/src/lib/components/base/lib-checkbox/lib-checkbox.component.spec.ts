import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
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

@Component({
    standalone: true,
    imports: [LibCheckboxComponent],
    template: `<lib-checkbox [checked]="checked()" (change)="record($event)">Pending</lib-checkbox>`,
})
class ChangeHostComponent {
    readonly checked = signal(false);
    readonly received: unknown[] = [];
    record(value: unknown): void {
        this.received.push(value);
    }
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

    /**
     * `change` is both this component's output and a native DOM event, and
     * Angular wires `(change)` to both. Before the native event was contained,
     * one click delivered the handler twice — once with the boolean, once with
     * a truthy `Event` — so `checked ? on : off` handlers silently re-armed
     * themselves on the way down.
     */
    it('emits change exactly once per toggle, with a boolean', () => {
        TestBed.configureTestingModule({ imports: [ChangeHostComponent] });
        const fixture = TestBed.createComponent(ChangeHostComponent);
        fixture.detectChanges();
        const input = fixture.nativeElement.querySelector(
            'input[type=checkbox]',
        ) as HTMLInputElement;

        input.click();
        fixture.detectChanges();
        expect(fixture.componentInstance.received).toEqual([true]);

        fixture.componentInstance.checked.set(true);
        fixture.detectChanges();
        input.click();
        fixture.detectChanges();
        expect(fixture.componentInstance.received).toEqual([true, false]);
    });

    it('disables the native input when the control is disabled', () => {
        const { fixture, input } = setup();
        fixture.componentInstance.ctrl.disable();
        fixture.detectChanges();
        expect(input().disabled).toBe(true);
    });
});
