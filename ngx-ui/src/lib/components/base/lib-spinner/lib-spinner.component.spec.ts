import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { LibSpinnerComponent } from './lib-spinner.component';

@Component({
    standalone: true,
    imports: [LibSpinnerComponent],
    template: `<lib-spinner [diameter]="diameter()" [label]="label()" />`,
})
class HostComponent {
    diameter = signal(24);
    label = signal('');
}

describe('LibSpinnerComponent', () => {
    const setup = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        return {
            fixture,
            host: () => fixture.nativeElement.querySelector('lib-spinner') as HTMLElement,
            circle: () =>
                fixture.nativeElement.querySelector('.lib-spinner__circle') as HTMLElement,
        };
    };

    it('exposes a busy progressbar role', () => {
        const { fixture, host } = setup();
        fixture.detectChanges();
        expect(host().getAttribute('role')).toBe('progressbar');
        expect(host().getAttribute('aria-busy')).toBe('true');
    });

    it('omits aria-label when no label is given, sets it otherwise', () => {
        const { fixture, host } = setup();
        fixture.detectChanges();
        expect(host().hasAttribute('aria-label')).toBe(false);

        fixture.componentInstance.label.set('Loading');
        fixture.detectChanges();
        expect(host().getAttribute('aria-label')).toBe('Loading');
    });

    it('sizes the ring from the diameter input', () => {
        const { fixture, circle } = setup();
        fixture.componentInstance.diameter.set(40);
        fixture.detectChanges();
        expect(circle().style.width).toBe('40px');
        expect(circle().style.height).toBe('40px');
    });
});
