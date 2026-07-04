import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { describe, it, expect } from 'vitest';
import { LibSelectComponent } from './lib-select.component';
import { LibOptionComponent } from './lib-option.component';
import { LibOptgroupComponent } from './lib-optgroup.component';

@Component({
    standalone: true,
    imports: [ReactiveFormsModule, LibSelectComponent, LibOptionComponent],
    template: `
        <lib-select [formControl]="ctrl" placeholder="Pick one">
            <lib-option [value]="1">One</lib-option>
            <lib-option [value]="2">Two</lib-option>
            <lib-option [value]="3" [disabled]="true">Three</lib-option>
        </lib-select>
    `,
})
class HostComponent {
    ctrl = new FormControl<number | null>(null);
}

describe('LibSelectComponent', () => {
    const setup = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        return {
            fixture,
            // The trigger is a readonly input (Aria select-only combobox).
            trigger: () => fixture.nativeElement.querySelector('.lib-select__trigger') as HTMLInputElement,
            // While open, the panel is lifted into the CDK overlay container,
            // so panel/options must be queried document-wide. Option rows are
            // stamped `.lib-option` divs (lib-option elements are blueprints).
            panel: () => document.querySelector('.lib-select__panel') as HTMLElement,
            options: () => Array.from(document.querySelectorAll('.lib-option')) as HTMLElement[],
        };
    };

    it('exposes a combobox trigger controlling a listbox', () => {
        const { trigger, panel } = setup();
        expect(trigger().getAttribute('role')).toBe('combobox');
        expect(trigger().getAttribute('aria-haspopup')).toBe('listbox');
        expect(trigger().hasAttribute('readonly')).toBe(true);
        expect(panel().getAttribute('role')).toBe('listbox');
        expect(trigger().getAttribute('aria-controls')).toBe(panel().id);
    });

    it('shows the placeholder until a value is selected, then the option label', () => {
        const { fixture, trigger } = setup();
        expect(trigger().placeholder).toBe('Pick one');
        expect(trigger().value).toBe('');
        fixture.componentInstance.ctrl.setValue(2);
        fixture.detectChanges();
        expect(trigger().value).toBe('Two');
    });

    it('opens on click and toggles aria-expanded', () => {
        const { fixture, trigger, panel } = setup();
        expect(trigger().getAttribute('aria-expanded')).toBe('false');
        trigger().click();
        fixture.detectChanges();
        expect(trigger().getAttribute('aria-expanded')).toBe('true');
        expect(panel().classList.contains('lib-select__panel--open')).toBe(true);
    });

    it('selects an option on click, writes the value, and marks it aria-selected', () => {
        const { fixture, trigger, options } = setup();
        trigger().click();
        fixture.detectChanges();
        options()[1].click();
        fixture.detectChanges();
        expect(fixture.componentInstance.ctrl.value).toBe(2);
        expect(options()[1].getAttribute('aria-selected')).toBe('true');
        expect(trigger().getAttribute('aria-expanded')).toBe('false'); // closed after select
    });

    it('does not select a disabled option', () => {
        const { fixture, trigger, options } = setup();
        trigger().click();
        fixture.detectChanges();
        options()[2].click();
        fixture.detectChanges();
        expect(fixture.componentInstance.ctrl.value).toBeNull();
    });

    it('navigates with ArrowDown and selects with Enter', () => {
        const { fixture, trigger, options } = setup();
        const keydown = (key: string) =>
            trigger().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
        keydown('ArrowDown'); // opens, focuses first option
        fixture.detectChanges();
        expect(trigger().getAttribute('aria-expanded')).toBe('true');
        expect(trigger().getAttribute('aria-activedescendant')).toBe(options()[0].id);
        keydown('ArrowDown');
        fixture.detectChanges();
        expect(trigger().getAttribute('aria-activedescendant')).toBe(options()[1].id);
        keydown('Enter');
        fixture.detectChanges();
        expect(fixture.componentInstance.ctrl.value).toBe(2);
        expect(trigger().getAttribute('aria-expanded')).toBe('false');
    });
});

@Component({
    standalone: true,
    imports: [LibSelectComponent, LibOptionComponent, LibOptgroupComponent],
    template: `
        <lib-select placeholder="Account">
            <lib-optgroup label="Cash">
                <lib-option value="checking">Checking</lib-option>
                <lib-option value="savings">Savings</lib-option>
            </lib-optgroup>
            <lib-option value="other">Other</lib-option>
        </lib-select>
    `,
})
class GroupedHostComponent {}

describe('LibSelectComponent (grouped)', () => {
    it('stamps optgroups as labelled role=group wrappers in declaration order', () => {
        TestBed.configureTestingModule({ imports: [GroupedHostComponent] });
        const fixture = TestBed.createComponent(GroupedHostComponent);
        fixture.detectChanges();

        const group = document.querySelector('.lib-optgroup')!;
        expect(group.getAttribute('role')).toBe('group');
        expect(group.getAttribute('aria-label')).toBe('Cash');
        expect(group.querySelectorAll('.lib-option').length).toBe(2);

        const all = Array.from(document.querySelectorAll('.lib-option')).map(o =>
            o.textContent?.trim(),
        );
        expect(all).toEqual(['Checking', 'Savings', 'Other']);
    });
});
