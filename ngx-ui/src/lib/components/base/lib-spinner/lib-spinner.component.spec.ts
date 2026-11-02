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

    it('sizes the ring from the diameter input, px floor and px/16 rem', () => {
        const { fixture, circle } = setup();
        fixture.componentInstance.diameter.set(40);
        fixture.detectChanges();
        // The stylesheet reads the custom property for width and height; the
        // rem term grows the ring with --lib-ui-scale, the px floor keeps 40px
        // where a look's root is a fraction of the default (styles/_tokens.scss).
        expect(circle().style.getPropertyValue('--lib-spinner-diameter')).toBe('max(40px, 2.5rem)');
    });
});
