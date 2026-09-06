import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { LibCapacityMeterComponent } from './lib-capacity-meter.component';

@Component({
    standalone: true,
    imports: [LibCapacityMeterComponent],
    template: `<lib-capacity-meter
        [label]="label()"
        [value]="value()"
        [max]="max()"
        [unit]="unit()"
        [maxSegments]="maxSegments()" />`,
})
class HostComponent {
    label = signal('CPU budget');
    value = signal(6);
    max = signal(8);
    unit = signal('');
    maxSegments = signal(12);
}

describe('LibCapacityMeterComponent', () => {
    const setup = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        return {
            fixture,
            host: fixture.componentInstance,
            track: () => fixture.nativeElement.querySelector('[role="meter"]') as HTMLElement,
            cells: () =>
                [...fixture.nativeElement.querySelectorAll('.lib-capacity-meter__cell')] as HTMLElement[],
            fill: () => fixture.nativeElement.querySelector('.lib-capacity-meter__fill') as HTMLElement | null,
        };
    };

    it('draws one cell per unit when the maximum is countable', () => {
        const { cells } = setup();
        expect(cells()).toHaveLength(8);
        expect(cells().filter(c => c.classList.contains('is-filled'))).toHaveLength(6);
    });

    it('falls back to a continuous bar past maxSegments, where counting stops helping', () => {
        const { fixture, host, cells, fill, track } = setup();
        host.max.set(1000);
        host.value.set(412);
        fixture.detectChanges();

        expect(cells()).toHaveLength(0);
        expect(fill()).not.toBeNull();
        expect(fill()!.style.inlineSize).toBe('41.2%');
        // The percent fill only resolves against a definite track width; the
        // is-continuous class is what carries it (a shrink-wrapped track
        // otherwise collapses to zero and the meter renders as nothing).
        expect(track().classList.contains('is-continuous')).toBe(true);
    });

    it('keeps the intrinsic cell-driven width while segmented', () => {
        const { track } = setup();
        expect(track().classList.contains('is-continuous')).toBe(false);
    });

    it('speaks the fraction, because a bare number tells a screen reader nothing', () => {
        const { fixture, host, track } = setup();
        expect(track().getAttribute('aria-valuetext')).toBe('6 of 8');

        host.unit.set('GB');
        fixture.detectChanges();
        expect(track().getAttribute('aria-valuetext')).toBe('6 of 8 GB');
    });

    it('exposes the meter role with its bounds', () => {
        const { track } = setup();
        expect(track().getAttribute('aria-valuenow')).toBe('6');
        expect(track().getAttribute('aria-valuemin')).toBe('0');
        expect(track().getAttribute('aria-valuemax')).toBe('8');
        expect(track().getAttribute('aria-label')).toBe('CPU budget');
    });

    it('derives tone from fullness so two meters cannot disagree about 90%', () => {
        const { fixture, host, track } = setup();
        expect(track().getAttribute('data-tone')).toBe('nominal');

        host.value.set(7); // 87.5%
        fixture.detectChanges();
        expect(track().getAttribute('data-tone')).toBe('high');

        host.value.set(8); // full
        fixture.detectChanges();
        expect(track().getAttribute('data-tone')).toBe('full');
    });

    it('clamps rather than overflowing when a value exceeds its maximum', () => {
        // Capacity reported over budget is a real thing a runner can say, and a
        // meter that draws nine cells in an eight-cell track is a layout bug on
        // top of a data problem.
        const { fixture, host, cells } = setup();
        host.value.set(99);
        fixture.detectChanges();

        expect(cells()).toHaveLength(8);
        expect(cells().filter(c => c.classList.contains('is-filled'))).toHaveLength(8);
    });

    it('survives a zero maximum without dividing by it', () => {
        const { fixture, host, fill } = setup();
        host.max.set(0);
        fixture.detectChanges();
        expect(fill()?.style.inlineSize).toBe('0%');
    });
});
