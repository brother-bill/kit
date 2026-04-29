import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { describe, it, expect } from 'vitest';
import { LibBtnDirective } from './lib-btn.directive';
import type { LibButtonVariant } from './lib-button.config';

@Component({
    standalone: true,
    imports: [LibBtnDirective, MatButtonModule],
    template: `<button mat-button [libBtn]="variant()">Click</button>`,
})
class HostComponent {
    variant = signal<LibButtonVariant>('primary');
}

describe('LibBtnDirective', () => {
    it('applies lib-btn-primary class for the primary variant', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const button = fixture.nativeElement.querySelector('button') as HTMLElement;
        expect(button.classList.contains('lib-btn-primary')).toBe(true);
        expect(button.classList.contains('lib-btn-secondary')).toBe(false);
    });

    it('switches the variant class when libBtn input changes', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        fixture.componentInstance.variant.set('secondary');
        fixture.detectChanges();
        const button = fixture.nativeElement.querySelector('button') as HTMLElement;
        expect(button.classList.contains('lib-btn-secondary')).toBe(true);
        expect(button.classList.contains('lib-btn-primary')).toBe(false);
    });

    it('coerces an empty-string libBtn attribute to the default variant (primary)', () => {
        @Component({
            standalone: true,
            imports: [LibBtnDirective, MatButtonModule],
            template: `<button mat-button libBtn>Default</button>`,
        })
        class BareHost {}
        TestBed.configureTestingModule({ imports: [BareHost] });
        const fixture = TestBed.createComponent(BareHost);
        fixture.detectChanges();
        const button = fixture.nativeElement.querySelector('button') as HTMLElement;
        expect(button.classList.contains('lib-btn-primary')).toBe(true);
    });

    it('skips variant styling when the host element carries a forbidden Material variant', () => {
        @Component({
            standalone: true,
            imports: [LibBtnDirective, MatButtonModule],
            template: `<button mat-raised-button libBtn>Raised</button>`,
        })
        class RaisedHost {}
        TestBed.configureTestingModule({ imports: [RaisedHost] });
        const fixture = TestBed.createComponent(RaisedHost);
        fixture.detectChanges();
        const button = fixture.nativeElement.querySelector('button') as HTMLElement;
        // Functionality applies (lib-btn class), but variant styling is skipped:
        expect(button.classList.contains('lib-btn')).toBe(true);
        expect(button.classList.contains('lib-btn-primary')).toBe(false);
    });
});
