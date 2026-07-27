import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { LibCategoryChipComponent } from './lib-category-chip.component';

@Component({
    standalone: true,
    imports: [LibCategoryChipComponent],
    template: `<lib-category-chip [category]="category()" [detailedInTitle]="detailedInTitle()" />`,
})
class HostComponent {
    category = signal<string | null>(null);
    detailedInTitle = signal(true);
}

describe('LibCategoryChipComponent', () => {
    const setup = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        return {
            fixture,
            chip: () => fixture.nativeElement.querySelector('.lib-category-chip') as HTMLElement,
            label: () =>
                fixture.nativeElement.querySelector('.lib-category-chip__label') as HTMLElement,
            iconUse: () => fixture.nativeElement.querySelector('use') as SVGUseElement,
        };
    };

    it('renders the parent label, icon, and tone for a detailed token', () => {
        const { fixture, chip, label, iconUse } = setup();
        fixture.componentInstance.category.set('FOOD_AND_DRINK_COFFEE');
        fixture.detectChanges();
        expect(label().textContent!.trim()).toBe('Food and Drink');
        expect(chip().getAttribute('data-tone')).toBe('primary');
        expect(iconUse().getAttribute('href')).toBe('#mi-restaurant');
        // Humanized detailed token surfaces via title (plain title-case,
        // like the app's formatCategoryName)
        expect(chip().getAttribute('title')).toBe('Food And Drink Coffee');
    });

    it('omits the title when the token is the primary itself', () => {
        const { fixture, chip } = setup();
        fixture.componentInstance.category.set('FOOD_AND_DRINK');
        fixture.detectChanges();
        expect(chip().hasAttribute('title')).toBe(false);
    });

    it('omits the title when detailedInTitle is false', () => {
        const { fixture, chip } = setup();
        fixture.componentInstance.category.set('FOOD_AND_DRINK_COFFEE');
        fixture.componentInstance.detailedInTitle.set(false);
        fixture.detectChanges();
        expect(chip().hasAttribute('title')).toBe(false);
    });

    it('falls back to neutral tone + category icon for unknown tokens', () => {
        const { fixture, chip, label, iconUse } = setup();
        fixture.componentInstance.category.set('MY_CUSTOM_CATEGORY');
        fixture.detectChanges();
        expect(chip().getAttribute('data-tone')).toBe('neutral');
        expect(label().textContent!.trim()).toBe('My Custom Category');
        expect(iconUse().getAttribute('href')).toBe('#mi-category');
    });

    it('renders an em dash for a null category', () => {
        const { fixture, label } = setup();
        fixture.detectChanges();
        expect(label().textContent!.trim()).toBe('—');
    });
});
