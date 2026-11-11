import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { LibChipComponent } from './lib-chip.component';

@Component({
    standalone: true,
    imports: [LibChipComponent],
    template: `<lib-chip [wrap]="wrap()">job #211 · failed, retried · running · 25m ago</lib-chip>`,
})
class HostComponent {
    wrap = signal(false);
}

describe('LibChipComponent', () => {
    const setup = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        return {
            fixture,
            host: fixture.componentInstance,
            chip: () => fixture.nativeElement.querySelector('lib-chip') as HTMLElement,
        };
    };

    it('stays one line by default', () => {
        const { chip } = setup();
        expect(chip().classList).toContain('lib-chip');
        expect(chip().classList).not.toContain('lib-chip--wrap');
    });

    it('opts into wrapping a long label', () => {
        const { fixture, host, chip } = setup();
        host.wrap.set(true);
        fixture.detectChanges();
        expect(chip().classList).toContain('lib-chip--wrap');
    });
});

@Component({
    standalone: true,
    imports: [LibChipComponent],
    template: `
        <button type="button" libChip data-toggle [selected]="on()">Unread</button>
        <button type="button" libChip data-action>Add filter</button>
        <lib-chip data-display [selected]="on()">Paid</lib-chip>
        <lib-chip data-role role="button" tabindex="0" [selected]="on()">Pending</lib-chip>
    `,
})
class ToggleHostComponent {
    on = signal(false);
}

describe('LibChipComponent — selected state (audit LIB-29)', () => {
    const setup = () => {
        TestBed.configureTestingModule({ imports: [ToggleHostComponent] });
        const fixture = TestBed.createComponent(ToggleHostComponent);
        fixture.detectChanges();
        const q = (sel: string) => fixture.nativeElement.querySelector(sel) as HTMLElement;
        return { fixture, host: fixture.componentInstance, q };
    };

    it('exposes selected as aria-pressed on a button chip, tracking the state', () => {
        const { fixture, host, q } = setup();
        const toggle = q('[data-toggle]');
        expect(toggle.classList).toContain('lib-chip');
        expect(toggle.getAttribute('aria-pressed')).toBe('false');
        expect(toggle.classList).not.toContain('lib-chip--emphasis');

        host.on.set(true);
        fixture.detectChanges();
        expect(toggle.getAttribute('aria-pressed')).toBe('true');
        expect(toggle.classList).toContain('lib-chip--emphasis');
    });

    it('does the same on a role="button" host', () => {
        const { fixture, host, q } = setup();
        expect(q('[data-role]').getAttribute('aria-pressed')).toBe('false');
        host.on.set(true);
        fixture.detectChanges();
        expect(q('[data-role]').getAttribute('aria-pressed')).toBe('true');
    });

    it('gives a button chip with selected unbound no pressed state (not a toggle)', () => {
        const { q } = setup();
        expect(q('[data-action]').hasAttribute('aria-pressed')).toBe(false);
    });

    it('never puts aria-pressed on a display chip, where the role does not allow it', () => {
        const { fixture, host, q } = setup();
        host.on.set(true);
        fixture.detectChanges();
        const display = q('[data-display]');
        expect(display.classList).toContain('lib-chip--emphasis');
        expect(display.hasAttribute('aria-pressed')).toBe(false);
    });
});
