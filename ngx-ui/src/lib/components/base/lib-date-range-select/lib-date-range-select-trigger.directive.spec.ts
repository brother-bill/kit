import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { describe, it, expect, vi } from 'vitest';
import { LibDateRangeSelectTriggerDirective } from './lib-date-range-select-trigger.directive';

interface FakePanel {
    isOpen: () => boolean;
    toggle: () => void;
    open: () => void;
    activeTrigger?: () => HTMLElement | null;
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
    imports: [LibDateRangeSelectTriggerDirective],
    template: `<button libDateRangeSelectTrigger [panel]="panel">Trigger</button>`,
})
class HostComponent {
    panel!: FakePanel;
}

describe('LibDateRangeSelectTriggerDirective', () => {
    it('sets aria-haspopup="dialog" on the host button', () => {
        const { panel } = makePanel(false);
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.panel = panel;
        fixture.detectChanges();

        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
        expect(button.getAttribute('aria-haspopup')).toBe('dialog');
    });

    it('aria-expanded reflects panel.isOpen()', () => {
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

    it('click triggers panel.toggle()', () => {
        const { panel, toggleSpy, openSpy } = makePanel(false);
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.panel = panel;
        fixture.detectChanges();

        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
        button.click();
        expect(toggleSpy).toHaveBeenCalledTimes(1);
        expect(openSpy).not.toHaveBeenCalled();
    });

    it('ArrowDown and ArrowUp call panel.open()', () => {
        const { panel, toggleSpy, openSpy } = makePanel(false);
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.panel = panel;
        fixture.detectChanges();

        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
        button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
        button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));

        expect(openSpy).toHaveBeenCalledTimes(2);
        expect(toggleSpy).not.toHaveBeenCalled();
    });

    it('aria-expanded stays false while the panel is open from another element', () => {
        const { panel, setOpen } = makePanel(false);
        const from = signal<HTMLElement | null>(null);
        panel.activeTrigger = () => from();
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.panel = panel;
        fixture.detectChanges();
        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;

        // Opened at a paginator label, say.
        from.set(document.createElement('button'));
        setOpen(true);
        fixture.detectChanges();
        expect(button.getAttribute('aria-expanded')).toBe('false');

        from.set(button);
        fixture.detectChanges();
        expect(button.getAttribute('aria-expanded')).toBe('true');
    });
});
