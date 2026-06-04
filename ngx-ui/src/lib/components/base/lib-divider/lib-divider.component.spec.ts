import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { LibDividerComponent } from './lib-divider.component';

@Component({
    standalone: true,
    imports: [LibDividerComponent],
    template: `<lib-divider [vertical]="vertical()" />`,
})
class HostComponent {
    vertical = signal(false);
}

describe('LibDividerComponent', () => {
    const setup = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        return { fixture, el: () => fixture.nativeElement.querySelector('lib-divider') as HTMLElement };
    };

    it('is a horizontal separator by default', () => {
        const { fixture, el } = setup();
        fixture.detectChanges();
        expect(el().getAttribute('role')).toBe('separator');
        expect(el().getAttribute('aria-orientation')).toBe('horizontal');
        expect(el().classList.contains('lib-divider--vertical')).toBe(false);
    });

    it('switches to a vertical separator', () => {
        const { fixture, el } = setup();
        fixture.componentInstance.vertical.set(true);
        fixture.detectChanges();
        expect(el().getAttribute('aria-orientation')).toBe('vertical');
        expect(el().classList.contains('lib-divider--vertical')).toBe(true);
    });
});
