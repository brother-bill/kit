import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { describe, it, expect, vi } from 'vitest';
import { LibPillSelectTriggerDirective } from './lib-pill-select-trigger.directive';

interface FakePanel {
    isOpen: () => boolean;
    toggle: () => void;
    open: () => void;
}

function makePanel(initialOpen = false): {
    panel: FakePanel;
    toggleSpy: ReturnType<typeof vi.fn>;
    openSpy: ReturnType<typeof vi.fn>;
    setOpen: (v: boolean) => void;
} {
    const isOpen = signal(initialOpen);
    const toggleSpy = vi.fn();
    const openSpy = vi.fn();
    return {
        panel: {
            isOpen: () => isOpen(),
            toggle: toggleSpy as unknown as () => void,
            open: openSpy as unknown as () => void,
        },
        toggleSpy,
        openSpy,
        setOpen: (v: boolean) => isOpen.set(v),
    };
}

@Component({
    standalone: true,
    imports: [LibPillSelectTriggerDirective],
    template: `<button libPillSelectTrigger [panel]="panel">Trigger</button>`,
})
class HostComponent {
    panel!: FakePanel;
}

describe('LibPillSelectTriggerDirective', () => {
    it('sets aria-haspopup="listbox" on the host button', () => {
        const { panel } = makePanel(false);
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.panel = panel;
        fixture.detectChanges();

        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
        expect(button.getAttribute('aria-haspopup')).toBe('listbox');
    });

    it('reflects panel.isOpen() in aria-expanded', () => {
        const { panel, setOpen } = makePanel(false);
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.panel = panel;
        fixture.detectChanges();

        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
        expect(button.getAttribute('aria-expanded')).toBe('false');

        setOpen(true);
        fixture.detectChanges();
        expect(button.getAttribute('aria-expanded')).toBe('true');
    });

    it('calls panel.toggle() on click', () => {
        const { panel, toggleSpy } = makePanel(false);
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.panel = panel;
        fixture.detectChanges();

        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
        button.click();
        expect(toggleSpy).toHaveBeenCalledTimes(1);
    });

    it('calls panel.open() on ArrowDown and ArrowUp keydown', () => {
        const { panel, openSpy } = makePanel(false);
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.panel = panel;
        fixture.detectChanges();

        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
        button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
        button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));

        expect(openSpy).toHaveBeenCalledTimes(2);
    });
});
