import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { LibBtnDirective } from './lib-btn.directive';
import type { LibButtonVariant, LibButtonAppearance } from './lib-button.config';

@Component({
    standalone: true,
    imports: [LibBtnDirective],
    template: `<button [libBtn]="variant()" [appearance]="appearance()">Click</button>`,
})
class HostComponent {
    variant = signal<LibButtonVariant>('primary');
    appearance = signal<LibButtonAppearance>('text');
}

describe('LibBtnDirective', () => {
    const setup = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        return {
            fixture,
            button: () => fixture.nativeElement.querySelector('button') as HTMLElement,
        };
    };

    it('always applies the base lib-btn class', () => {
        const { fixture, button } = setup();
        fixture.detectChanges();
        expect(button().classList.contains('lib-btn')).toBe(true);
    });

    it('applies the BEM variant modifier for the colour intent', () => {
        const { fixture, button } = setup();
        fixture.detectChanges();
        expect(button().classList.contains('lib-btn--primary')).toBe(true);
        expect(button().classList.contains('lib-btn--secondary')).toBe(false);
    });

    it('switches the variant modifier when libBtn changes (incl. warn/neutral)', () => {
        const { fixture, button } = setup();
        fixture.componentInstance.variant.set('warn');
        fixture.detectChanges();
        expect(button().classList.contains('lib-btn--warn')).toBe(true);
        expect(button().classList.contains('lib-btn--primary')).toBe(false);

        fixture.componentInstance.variant.set('neutral');
        fixture.detectChanges();
        expect(button().classList.contains('lib-btn--neutral')).toBe(true);
        expect(button().classList.contains('lib-btn--warn')).toBe(false);
    });

    it('applies the appearance modifier', () => {
        const { fixture, button } = setup();
        fixture.componentInstance.appearance.set('filled');
        fixture.detectChanges();
        expect(button().classList.contains('lib-btn--filled')).toBe(true);

        fixture.componentInstance.appearance.set('icon');
        fixture.detectChanges();
        expect(button().classList.contains('lib-btn--icon')).toBe(true);
        expect(button().classList.contains('lib-btn--filled')).toBe(false);
    });

    it('coerces a bare libBtn attribute to the default variant (primary)', () => {
        @Component({
            standalone: true,
            imports: [LibBtnDirective],
            template: `<button appearance="text" libBtn>Default</button>`,
        })
        class BareHost {}
        TestBed.configureTestingModule({ imports: [BareHost] });
        const fixture = TestBed.createComponent(BareHost);
        fixture.detectChanges();
        const button = fixture.nativeElement.querySelector('button') as HTMLElement;
        expect(button.classList.contains('lib-btn--primary')).toBe(true);
    });
});
