import { Component } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { describe, it, expect } from 'vitest';
import {
    LibButtonToggleComponent,
    LibButtonToggleGroupComponent,
} from './lib-button-toggle.component';

@Component({
    standalone: true,
    imports: [ReactiveFormsModule, LibButtonToggleGroupComponent, LibButtonToggleComponent],
    template: `
        <lib-button-toggle-group [formControl]="ctrl">
            <lib-button-toggle value="add">Add</lib-button-toggle>
            <lib-button-toggle value="withdraw">Withdraw</lib-button-toggle>
        </lib-button-toggle-group>
    `,
})
class HostComponent {
    ctrl = new FormControl<string>('add');
}

describe('LibButtonToggle', () => {
    const make = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const buttons = fixture.nativeElement.querySelectorAll(
            '.lib-button-toggle__btn',
        ) as NodeListOf<HTMLButtonElement>;
        return { fixture, buttons };
    };

    it('marks the option matching the control value as selected', () => {
        const { buttons } = make();
        expect(buttons[0].getAttribute('aria-checked')).toBe('true');
        expect(buttons[1].getAttribute('aria-checked')).toBe('false');
    });

    it('clicking an option updates the form control', () => {
        const { fixture, buttons } = make();
        buttons[1].click();
        fixture.detectChanges();
        expect(fixture.componentInstance.ctrl.value).toBe('withdraw');
        expect(buttons[1].getAttribute('aria-checked')).toBe('true');
    });

    const press = (target: HTMLElement, key: string) => {
        target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    };

    it('ArrowRight / ArrowLeft move focus to the adjacent option and select it, wrapping', () => {
        const { fixture, buttons } = make();
        buttons[0].focus();
        press(buttons[0], 'ArrowRight');
        fixture.detectChanges();
        expect(document.activeElement).toBe(buttons[1]);
        expect(fixture.componentInstance.ctrl.value).toBe('withdraw');
        expect(buttons[1].getAttribute('aria-checked')).toBe('true');

        press(buttons[1], 'ArrowRight');
        fixture.detectChanges();
        expect(document.activeElement).toBe(buttons[0]);
        expect(fixture.componentInstance.ctrl.value).toBe('add');

        press(buttons[0], 'ArrowLeft');
        fixture.detectChanges();
        expect(document.activeElement).toBe(buttons[1]);
        expect(fixture.componentInstance.ctrl.value).toBe('withdraw');
    });

    it('Home and End select the first and last option', () => {
        const { fixture, buttons } = make();
        buttons[0].focus();
        press(buttons[0], 'End');
        fixture.detectChanges();
        expect(document.activeElement).toBe(buttons[1]);
        expect(fixture.componentInstance.ctrl.value).toBe('withdraw');
        press(buttons[1], 'Home');
        fixture.detectChanges();
        expect(document.activeElement).toBe(buttons[0]);
        expect(fixture.componentInstance.ctrl.value).toBe('add');
    });

    it('keeps every option a tab stop (no roving tabindex)', () => {
        const { buttons } = make();
        expect(buttons[0].tabIndex).toBe(0);
        expect(buttons[1].tabIndex).toBe(0);
    });

    it('uses role=radiogroup/radio for AT', () => {
        const { fixture, buttons } = make();
        const group = fixture.nativeElement.querySelector('lib-button-toggle-group');
        expect(group.getAttribute('role')).toBe('radiogroup');
        expect(buttons[0].getAttribute('role')).toBe('radio');
    });
});
