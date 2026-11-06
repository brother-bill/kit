import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { describe, it, expect, beforeEach } from 'vitest';
import { DayNightToggleComponent } from './day-night-toggle.component';

@Component({
    standalone: true,
    imports: [DayNightToggleComponent],
    template: `
        <lib-day-night-toggle [isChecked$]="light$" [label]="label()" (checked)="emitted.push($event)" />
        <lib-day-night-toggle [isChecked$]="light$" />
    `,
})
class HostComponent {
    readonly light$ = new BehaviorSubject(true);
    readonly label = signal('Dark mode');
    readonly emitted: boolean[] = [];
}

describe('DayNightToggleComponent', () => {
    let host: HostComponent;
    let root: HTMLElement;
    let detect: () => void;

    beforeEach(() => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        host = fixture.componentInstance;
        root = fixture.nativeElement as HTMLElement;
        detect = () => fixture.detectChanges();
    });

    const switches = () => Array.from(root.querySelectorAll<HTMLInputElement>('input'));
    const first = () => switches()[0];
    /** The accessible name, as aria-labelledby gives it. */
    const nameOf = (input: HTMLInputElement) =>
        (input.getAttribute('aria-labelledby') ?? '')
            .split(' ')
            .map(id => root.querySelector(`[id="${id}"]`)?.textContent.trim() ?? '')
            .join(' ');

    describe('role, name and state (WCAG 4.1.2)', () => {
        it('is a native checkbox with the switch role', () => {
            expect(first().type).toBe('checkbox');
            expect(first().getAttribute('role')).toBe('switch');
        });

        it('is named by its visible label', () => {
            expect(nameOf(first())).toBe('Dark mode');
            const label = root.querySelector(`label[for="${first().id}"]`);
            expect(label?.textContent.trim()).toBe('Dark mode');
        });

        it('takes a translated label', () => {
            host.label.set('Modo oscuro');
            detect();
            expect(nameOf(first())).toBe('Modo oscuro');
        });

        it('is off in the light theme and on in the dark one', () => {
            expect(first().checked).toBe(false);
            host.light$.next(false);
            detect();
            expect(first().checked).toBe(true);
        });

        it('keeps the drawing out of the accessibility tree', () => {
            expect(root.querySelector('.toggle')?.getAttribute('aria-hidden')).toBe('true');
        });

        it('no longer carries the untranslated "Theme:" text', () => {
            expect(root.textContent).not.toContain('Theme:');
        });

        it('gives every instance its own id', () => {
            const [a, b] = switches();
            expect(a.id).toBeTruthy();
            expect(a.id).not.toBe(b.id);
            expect(a.getAttribute('aria-labelledby')).not.toBe(b.getAttribute('aria-labelledby'));
            expect(root.querySelector('#hide-checkbox')).toBeNull();
        });
    });

    describe('keyboard', () => {
        it('the switch itself is the tab stop', () => {
            expect(first().tabIndex).toBe(0);
            expect(first().hasAttribute('tabindex')).toBe(false);
            expect(root.querySelectorAll('[tabindex]')).toHaveLength(0);
            first().focus();
            expect(document.activeElement).toBe(first());
        });

        it('Space (the native activation) toggles it and emits the new light state', () => {
            first().focus();
            first().click();
            expect(first().checked).toBe(true);
            expect(host.emitted).toEqual([false]);
            first().click();
            expect(host.emitted).toEqual([false, true]);
        });

        it('Enter toggles it too', () => {
            first().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
            expect(first().checked).toBe(true);
            expect(host.emitted).toEqual([false]);
        });

        it('a held Enter toggles once, not on every auto-repeat', () => {
            first().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
            first().dispatchEvent(
                new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true, cancelable: true }),
            );
            expect(host.emitted).toEqual([false]);
        });

        it('clicking the label toggles it', () => {
            (root.querySelector('.toggle-label') as HTMLElement).click();
            expect(host.emitted).toEqual([false]);
        });
    });
});
