import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { LibStatComponent } from './lib-stat.component';

@Component({
    standalone: true,
    imports: [LibStatComponent],
    template: `<lib-stat [label]="label()" [value]="value()" [unit]="unit()" [delta]="delta()" />`,
})
class HostComponent {
    label = signal('Spend today');
    value = signal<string | number>('$21.73');
    unit = signal('');
    delta = signal<number | string | null>(null);
}

describe('LibStatComponent', () => {
    const setup = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const q = (sel: string) => fixture.nativeElement.querySelector(sel) as HTMLElement | null;
        return {
            fixture,
            host: fixture.componentInstance,
            label: () => q('.lib-stat__label'),
            valueEl: () => q('.lib-stat__value'),
            unitEl: () => q('.lib-stat__unit'),
            delta: () => q('.lib-stat__delta'),
            icon: () => q('.lib-stat__delta-icon'),
            spoken: () => q('.lib-stat__sr'),
        };
    };

    it('renders the label and the value as the consumer formatted it', () => {
        const { label, valueEl } = setup();
        expect(label()!.textContent).toBe('Spend today');
        expect(valueEl()!.textContent).toBe('$21.73');
    });

    it('renders the unit only when one is given', () => {
        const { fixture, host, unitEl } = setup();
        expect(unitEl()).toBeNull();

        host.value.set(412);
        host.unit.set('GB');
        fixture.detectChanges();
        expect(unitEl()!.textContent).toBe('GB');
    });

    it('renders no delta when none is measured — unmeasured and unchanged are different claims', () => {
        const { delta } = setup();
        expect(delta()).toBeNull();
    });

    it('carries an upward delta as arrow plus text sign, never colour alone', () => {
        const { fixture, host, delta, icon, spoken } = setup();
        host.delta.set(8.28);
        fixture.detectChanges();

        expect(delta()!.getAttribute('data-direction')).toBe('up');
        expect(icon()!.getAttribute('data-icon')).toBe('trending_up');
        expect(delta()!.textContent).toContain('+8.28');
        expect(spoken()!.textContent).toBe('up 8.28');
    });

    it('carries a downward delta the same way', () => {
        const { fixture, host, delta, icon, spoken } = setup();
        host.delta.set(-2);
        fixture.detectChanges();

        expect(delta()!.getAttribute('data-direction')).toBe('down');
        expect(icon()!.getAttribute('data-icon')).toBe('trending_down');
        expect(delta()!.textContent).toContain('−2');
        expect(spoken()!.textContent).toBe('down 2');
    });

    it('states a zero delta as "no change" with no arrow, because flat has no direction', () => {
        const { fixture, host, delta, icon, spoken } = setup();
        host.delta.set(0);
        fixture.detectChanges();

        expect(delta()!.getAttribute('data-direction')).toBe('flat');
        expect(icon()).toBeNull();
        expect(delta()!.textContent).toContain('±0');
        expect(spoken()!.textContent).toBe('no change');
    });

    it('treats an unparseable delta as absent rather than rendering NaN', () => {
        const { fixture, host, delta } = setup();
        host.delta.set('not a number');
        fixture.detectChanges();
        expect(delta()).toBeNull();
    });

    it('hides the sign glyph from assistive tech in favour of the spoken form', () => {
        const { fixture, host, delta } = setup();
        host.delta.set(3);
        fixture.detectChanges();

        const glyph = delta()!.querySelector('span[aria-hidden="true"]');
        expect(glyph!.textContent).toBe('+3');
    });
});
