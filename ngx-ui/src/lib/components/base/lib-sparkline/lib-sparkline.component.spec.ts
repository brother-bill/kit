import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { LibSparklineComponent } from './lib-sparkline.component';

@Component({
    standalone: true,
    imports: [LibSparklineComponent],
    template: `<lib-sparkline
        [values]="values()"
        [label]="label()"
        [unit]="unit()"
        [area]="area()" />`,
})
class HostComponent {
    values = signal<readonly number[]>([7.96, 10.79, 15.37, 13.45]);
    label = signal('Daily spend');
    unit = signal('$');
    area = signal(false);
}

describe('LibSparklineComponent', () => {
    const setup = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        return {
            fixture,
            host: fixture.componentInstance,
            svg: () => fixture.nativeElement.querySelector('svg') as SVGElement,
            line: () => fixture.nativeElement.querySelector('.lib-sparkline__line') as SVGPathElement,
            area: () =>
                fixture.nativeElement.querySelector('.lib-sparkline__area') as SVGPathElement | null,
            last: () => fixture.nativeElement.querySelector('.lib-sparkline__last') as SVGCircleElement | null,
        };
    };

    it('describes the series in words, not just as a shape', () => {
        // "A line that goes up" describes nothing to someone who cannot see it.
        const { svg } = setup();
        expect(svg().getAttribute('role')).toBe('img');
        expect(svg().getAttribute('aria-label')).toBe(
            'Daily spend: 4 points from $7.96 to $15.37, latest $13.45, trending up',
        );
    });

    it('reports a downward series as trending down', () => {
        const { fixture, host, svg } = setup();
        host.values.set([20, 10, 5]);
        fixture.detectChanges();
        expect(svg().getAttribute('aria-label')).toContain('trending down');
    });

    it('draws nothing for fewer than two points, because one point is not a trend', () => {
        const { fixture, host, line, last } = setup();
        host.values.set([42]);
        fixture.detectChanges();

        expect(line().getAttribute('d')).toBe('');
        expect(last()).toBeNull();
    });

    it('centers a flat series instead of dividing by a zero range', () => {
        const { fixture, host, line } = setup();
        host.values.set([5, 5, 5]);
        fixture.detectChanges();

        const d = line().getAttribute('d') ?? '';
        expect(d).not.toBe('');
        // viewBox height is 28, so a flat line sits at 14 rather than clinging
        // to an edge or producing NaN.
        expect(d).toMatch(/,14\.00/);
        expect(d).not.toContain('NaN');
    });

    it('ignores non-finite values rather than emitting NaN into the path', () => {
        const { fixture, host, line } = setup();
        host.values.set([1, Number.NaN, 3, Number.POSITIVE_INFINITY]);
        fixture.detectChanges();
        expect(line().getAttribute('d')).not.toContain('NaN');
    });

    it('marks the latest point, which is the question a sparkline is asked', () => {
        const { last } = setup();
        expect(last()).not.toBeNull();
    });

    it('fills under the line only when asked', () => {
        const { fixture, host, area } = setup();
        expect(area()).toBeNull();

        host.area.set(true);
        fixture.detectChanges();
        expect(area()?.getAttribute('d')).toContain('Z');
    });

    it('says so when there is no data at all', () => {
        const { fixture, host, svg } = setup();
        host.values.set([]);
        fixture.detectChanges();
        expect(svg().getAttribute('aria-label')).toBe('Daily spend: no data');
    });
});
