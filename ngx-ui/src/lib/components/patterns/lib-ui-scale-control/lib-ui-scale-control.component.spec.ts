import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
    LibUiScaleService,
    provideUiScale,
} from '../../../services/ui-scale/lib-ui-scale.service';
import { LibMemoryStorage } from '../../../storage/lib-storage';
import { LibUiScaleControlComponent } from './lib-ui-scale-control.component';

function setViewportWidth(width: number): void {
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width });
}

/** The accessible name of an element labeled by text content or `aria-labelledby`. */
function accessibleName(el: Element): string {
    const labelledBy = el.getAttribute('aria-labelledby');
    if (labelledBy) {
        return labelledBy
            .split(/\s+/)
            .map(id => document.getElementById(id)?.textContent.trim() ?? '')
            .join(' ');
    }
    return el.getAttribute('aria-label') ?? el.textContent.replace(/\s+/g, ' ').trim();
}

describe('LibUiScaleControlComponent', () => {
    beforeEach(() => setViewportWidth(1280));
    afterEach(() => TestBed.resetTestingModule());

    const make = (inputs: Record<string, unknown> = {}) => {
        TestBed.configureTestingModule({
            imports: [LibUiScaleControlComponent],
            providers: [provideUiScale({ applyToDocument: false, storage: LibMemoryStorage })],
        });
        const fixture = TestBed.createComponent(LibUiScaleControlComponent);
        for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
        fixture.detectChanges();
        const el = fixture.nativeElement as HTMLElement;
        const group = el.querySelector('[role="radiogroup"]')!;
        const options = Array.from(el.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
        return { fixture, el, group, options, service: TestBed.inject(LibUiScaleService) };
    };

    const press = (target: HTMLElement, key: string) =>
        target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

    it('renders the five presets with 100% labeled Default, and the group named by the visible label', () => {
        const { group, options } = make();
        expect(accessibleName(group)).toBe('Text size');
        expect(options.map(accessibleName)).toEqual([
            '87.5%',
            'Default (100%)',
            '112.5%',
            '125%',
            '150%',
        ]);
    });

    it('exposes the selected preset as aria-checked, following the stored preference', () => {
        const { options, service } = make();
        expect(service.preference()).toBe(1);
        expect(options.map(o => o.getAttribute('aria-checked'))).toEqual([
            'false',
            'true',
            'false',
            'false',
            'false',
        ]);
    });

    it('clicking a preset writes the preference and moves the checked state', () => {
        const { fixture, options, service } = make();
        options[3].click();
        fixture.detectChanges();
        expect(service.preference()).toBe(1.25);
        expect(options[3].getAttribute('aria-checked')).toBe('true');
        expect(options[1].getAttribute('aria-checked')).toBe('false');
    });

    it('arrow keys move focus to the adjacent preset and select it', () => {
        const { fixture, options, service } = make();
        options[1].focus();
        press(options[1], 'ArrowRight');
        fixture.detectChanges();
        expect(document.activeElement).toBe(options[2]);
        expect(service.preference()).toBe(1.125);
        expect(options[2].getAttribute('aria-checked')).toBe('true');

        press(options[2], 'ArrowLeft');
        press(options[1], 'ArrowLeft');
        fixture.detectChanges();
        expect(document.activeElement).toBe(options[0]);
        expect(service.preference()).toBe(0.875);

        press(options[0], 'End');
        fixture.detectChanges();
        expect(document.activeElement).toBe(options[4]);
        expect(service.preference()).toBe(1.5);
    });

    it('shows the effective size as a polite live region, and updates it with the preference', () => {
        const { fixture, el, options } = make();
        const effective = el.querySelector('.lib-ui-scale-control__effective')!;
        expect(effective.getAttribute('aria-live')).toBe('polite');
        expect(effective.textContent.replace(/\s+/g, ' ').trim()).toBe('Current size: 100%');
        options[3].click();
        fixture.detectChanges();
        expect(effective.textContent.replace(/\s+/g, ' ').trim()).toBe('Current size: 125%');
    });

    it('reports the viewport default in the effective size, not just the preference', () => {
        setViewportWidth(1920);
        const { el } = make();
        const effective = el.querySelector('.lib-ui-scale-control__effective')!;
        expect(effective.textContent.replace(/\s+/g, ' ').trim()).toBe('Current size: 110%');
    });

    it('takes its labels from inputs and can hide the effective size', () => {
        const { el, group, options } = make({
            label: 'Größe',
            defaultOptionLabel: 'Standard',
            showEffective: false,
        });
        expect(accessibleName(group)).toBe('Größe');
        expect(accessibleName(options[1])).toBe('Standard (100%)');
        expect(el.querySelector('.lib-ui-scale-control__effective')).toBeNull();
    });
});
