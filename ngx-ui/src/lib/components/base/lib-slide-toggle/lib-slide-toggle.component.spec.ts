import { Component, signal, type WritableSignal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { describe, it, expect } from 'vitest';
import { LibSlideToggleComponent } from './lib-slide-toggle.component';

@Component({
    standalone: true,
    imports: [ReactiveFormsModule, LibSlideToggleComponent],
    template: `<lib-slide-toggle [formControl]="ctrl" (change)="changes.push($event)" />`,
})
class HostComponent {
    ctrl = new FormControl(false);
    changes: boolean[] = [];
    open: WritableSignal<boolean> = signal(false);
}

describe('LibSlideToggleComponent', () => {
    const make = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const input = fixture.nativeElement.querySelector(
            'input[type=checkbox]',
        ) as HTMLInputElement;
        return { fixture, input };
    };

    it('reflects the bound form control value', () => {
        const { fixture, input } = make();
        fixture.componentInstance.ctrl.setValue(true);
        fixture.detectChanges();
        expect(input.checked).toBe(true);
    });

    it('toggling updates the control and emits change', () => {
        const { fixture, input } = make();
        input.checked = true;
        input.dispatchEvent(new Event('change'));
        fixture.detectChanges();
        expect(fixture.componentInstance.ctrl.value).toBe(true);
        expect(fixture.componentInstance.changes).toEqual([true]);
    });

    it('a real (bubbling) change reaches a host (change) binding once, as a boolean', () => {
        const { fixture, input } = make();
        input.checked = true;
        input.dispatchEvent(new Event('change', { bubbles: true }));
        fixture.detectChanges();
        expect(fixture.componentInstance.changes).toEqual([true]);
    });

    it('renders role=switch for assistive tech', () => {
        const { input } = make();
        expect(input.getAttribute('role')).toBe('switch');
    });
});
