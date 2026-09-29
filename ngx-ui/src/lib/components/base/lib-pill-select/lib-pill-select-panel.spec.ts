import { TestBed } from '@angular/core/testing';
import { Component, signal, type WritableSignal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { LibPillSelectPanelComponent } from './lib-pill-select-panel.component';
import type { PillSelectOption } from './lib-pill-select.types';

@Component({
    standalone: true,
    imports: [LibPillSelectPanelComponent],
    template: `
        <button #t>Trigger</button>
        <lib-pill-select-panel
            label="Select"
            [options]="options()"
            [(value)]="value"
            [triggerElement]="t" />
    `,
})
class HostComponent {
    options = signal<PillSelectOption[]>([
        { value: 'a', label: 'A' },
        { value: 'b', label: 'B' },
        { value: 'c', label: 'C' },
    ]);
    value: WritableSignal<string | null> = signal<string | null>(null);
}

describe('LibPillSelectPanelComponent', () => {
    it('two-way binding via [(value)] reflects programmatic changes (regression: model-shadow bug)', () => {
        // The panel previously declared a manual `valueChange = output<>()` that shadowed
        // the model signal's auto-output, breaking two-way binding silently.
        // This test guards against the shadow returning.
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();

        const panelEl = fixture.nativeElement.querySelector('lib-pill-select-panel');
        expect(panelEl).not.toBeNull();

        // Initial state propagates (parent → child).
        fixture.componentInstance.value.set('b');
        fixture.detectChanges();

        // The model's auto-output flows back: setting via the panel's `value.set()` from
        // a child interaction should update the parent. Since user-interaction simulation
        // requires the listbox's roving focus to be wired (DOM-heavy), we directly invoke
        // the panel instance's value model to assert the binding contract.
        const panelDe = fixture.debugElement.query(({ name }) => name === 'lib-pill-select-panel');
        const panelInst = panelDe.componentInstance as LibPillSelectPanelComponent;

        panelInst.value.set('c');
        fixture.detectChanges();
        expect(fixture.componentInstance.value()).toBe('c');

        panelInst.value.set(null);
        fixture.detectChanges();
        expect(fixture.componentInstance.value()).toBeNull();
    });

    it('clear() resets value to null and propagates through the model output', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();

        const panelDe = fixture.debugElement.query(({ name }) => name === 'lib-pill-select-panel');
        const panelInst = panelDe.componentInstance as LibPillSelectPanelComponent;

        panelInst.value.set('a');
        fixture.detectChanges();
        expect(fixture.componentInstance.value()).toBe('a');

        panelInst.clear();
        fixture.detectChanges();
        expect(fixture.componentInstance.value()).toBeNull();
    });

    it('displayValue falls back to the label when no value is set', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();

        const panelDe = fixture.debugElement.query(({ name }) => name === 'lib-pill-select-panel');
        const panelInst = panelDe.componentInstance as LibPillSelectPanelComponent;
        // No value selected → display the label passed by the host.
        expect(panelInst.displayValue()).toBe('Select');
    });

    it('displayValue returns the matched option label when a value is selected', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.value.set('b');
        fixture.detectChanges();

        const panelDe = fixture.debugElement.query(({ name }) => name === 'lib-pill-select-panel');
        const panelInst = panelDe.componentInstance as LibPillSelectPanelComponent;
        expect(panelInst.displayValue()).toBe('B');
    });

    it('opens with focus on the active option, which carries the ring (non-searchable panel, #1155)', async () => {
        // The ring is scoped to a focused listbox so a filter panel never rings an
        // option focus has not reached. This panel has no search box: focus starts
        // on the list, so the ring must be there from the moment it opens.
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.value.set('b');
        fixture.detectChanges();
        await fixture.whenStable();

        const panelDe = fixture.debugElement.query(({ name }) => name === 'lib-pill-select-panel');
        const panelInst = panelDe.componentInstance as LibPillSelectPanelComponent;
        panelInst.open();
        fixture.detectChanges();
        // The overlay defers initial focus one frame (rAF is a timer in test-setup).
        await new Promise<void>(resolve => setTimeout(resolve, 0));
        fixture.detectChanges();

        const popup = document.querySelector('.lib-pill-select-popup.is-open') as HTMLElement;
        const active = popup.querySelector('[ngOption][data-active="true"]');
        expect(active).not.toBeNull();
        expect(document.activeElement).toBe(active);
        const ringed = popup.querySelectorAll(
            '[ngListbox]:focus-within [ngOption][data-active="true"]',
        );
        expect(Array.from(ringed)).toEqual([active]);

        panelInst.close(false);
    });
});
