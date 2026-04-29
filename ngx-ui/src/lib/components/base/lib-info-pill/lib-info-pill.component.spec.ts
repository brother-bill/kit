import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { LibInfoPillComponent } from './lib-info-pill.component';

@Component({
    standalone: true,
    imports: [LibInfoPillComponent],
    template: `<lib-info-pill [variant]="variant" [showDot]="showDot">{{ label }}</lib-info-pill>`,
})
class HostComponent {
    variant: 'success' | 'error' | 'warn' | 'info' | 'neutral' | 'primary' | 'tertiary' = 'neutral';
    showDot = false;
    label = 'New';
}

describe('LibInfoPillComponent', () => {
    it('renders the projected label', () => {
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const pill = fixture.nativeElement.querySelector('.lib-info-pill') as HTMLElement;
        expect(pill?.textContent).toContain('New');
    });

    it('reflects the variant on the data-variant attribute', () => {
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.variant = 'success';
        fixture.detectChanges();
        const pill = fixture.nativeElement.querySelector('.lib-info-pill') as HTMLElement;
        expect(pill?.getAttribute('data-variant')).toBe('success');
    });

    it('omits the dot indicator by default', () => {
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const dot = fixture.nativeElement.querySelector('.lib-info-pill-dot');
        expect(dot).toBeNull();
    });

    it('renders the dot indicator when showDot is true', () => {
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.showDot = true;
        fixture.detectChanges();
        const dot = fixture.nativeElement.querySelector('.lib-info-pill-dot');
        expect(dot).not.toBeNull();
        // Dot is decorative, must not announce to screen readers.
        expect(dot?.getAttribute('aria-hidden')).toBe('true');
    });
});
