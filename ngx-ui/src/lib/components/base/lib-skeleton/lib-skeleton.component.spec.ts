import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { LibSkeletonComponent, type LibSkeletonShape } from './lib-skeleton.component';

@Component({
    standalone: true,
    imports: [LibSkeletonComponent],
    template: `<lib-skeleton [shape]="shape()" [count]="count()" [width]="width()" [height]="height()" />`,
})
class HostComponent {
    shape = signal<LibSkeletonShape>('line');
    count = signal<number>(1);
    width = signal<string | undefined>(undefined);
    height = signal<string | undefined>(undefined);
}

@Component({
    standalone: true,
    imports: [LibSkeletonComponent],
    template: `<lib-skeleton shape="block" count="3" />`,
})
class StaticAttrHostComponent {}

describe('LibSkeletonComponent', () => {
    const setup = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const el = () => fixture.nativeElement.querySelector('lib-skeleton') as HTMLElement;
        const bones = () => el().querySelectorAll('.lib-skeleton__bone');
        const set = (fn: (h: HostComponent) => void) => {
            fn(fixture.componentInstance);
            fixture.detectChanges();
        };
        return { el, bones, set };
    };

    it('is hidden from assistive tech: placeholders are not content', () => {
        const { el } = setup();
        expect(el().getAttribute('aria-hidden')).toBe('true');
        expect(el().hasAttribute('role')).toBe(false);
    });

    it('draws one line by default', () => {
        const { el, bones } = setup();
        expect(el().getAttribute('data-shape')).toBe('line');
        expect(bones().length).toBe(1);
    });

    it.each<LibSkeletonShape>(['line', 'block', 'roundel'])('exposes the %s shape for styling', (shape) => {
        const { el, set } = setup();
        set((h) => h.shape.set(shape));
        expect(el().getAttribute('data-shape')).toBe(shape);
    });

    it('repeats the shape `count` times', () => {
        const { bones, set } = setup();
        set((h) => h.count.set(4));
        expect(bones().length).toBe(4);
    });

    it('draws one when count is below 1 or not a number', () => {
        const { bones, set } = setup();
        set((h) => h.count.set(0));
        expect(bones().length).toBe(1);
        set((h) => h.count.set(Number.NaN));
        expect(bones().length).toBe(1);
    });

    it('accepts count as a static attribute string', () => {
        TestBed.configureTestingModule({ imports: [StaticAttrHostComponent] });
        const fixture = TestBed.createComponent(StaticAttrHostComponent);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelectorAll('.lib-skeleton__bone').length).toBe(3);
    });

    it('passes width and height through as custom properties, and clears them when unset', () => {
        const { el, set } = setup();
        set((h) => {
            h.width.set('60%');
            h.height.set('2rem');
        });
        expect(el().style.getPropertyValue('--lib-skeleton-width')).toBe('60%');
        expect(el().style.getPropertyValue('--lib-skeleton-height')).toBe('2rem');
        set((h) => {
            h.width.set(undefined);
            h.height.set(undefined);
        });
        expect(el().style.getPropertyValue('--lib-skeleton-width')).toBe('');
        expect(el().style.getPropertyValue('--lib-skeleton-height')).toBe('');
    });
});
