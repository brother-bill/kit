import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { LibCommandBarComponent } from './lib-command-bar.component';

@Component({
    standalone: true,
    imports: [LibCommandBarComponent],
    template: `
        <button type="button" class="outside">outside</button>
        <lib-command-bar
            [(value)]="query"
            placeholder="Search… or ask AI"
            panelLabel="Assistant"
            [autoExpand]="autoExpand()"
            [withPanel]="withPanel()"
            (submitted)="submitted.push($event)"
            (inputFocus)="focuses = focuses + 1">
            <div libCommandBarPanel>
                <button type="button" class="prompt">Top categories</button>
            </div>
        </lib-command-bar>
    `,
})
class HostComponent {
    query = signal('');
    autoExpand = signal(true);
    withPanel = signal(true);
    submitted: string[] = [];
    focuses = 0;
}

describe('LibCommandBarComponent', () => {
    const make = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const input = fixture.nativeElement.querySelector(
            '.lib-command-bar__input',
        ) as HTMLInputElement;
        const panel = () => fixture.nativeElement.querySelector('.lib-command-bar__panel') as HTMLElement;
        return { fixture, input, panel };
    };

    it('expands on focus and exposes disclosure semantics', () => {
        const { fixture, input, panel } = make();
        expect(input.getAttribute('aria-expanded')).toBe('false');
        expect(panel().hidden).toBe(true);
        input.dispatchEvent(new Event('focus'));
        fixture.detectChanges();
        expect(input.getAttribute('aria-expanded')).toBe('true');
        expect(panel().hidden).toBe(false);
        expect(input.getAttribute('aria-controls')).toBe(panel().id);
        expect(panel().getAttribute('role')).toBe('region');
        expect(panel().getAttribute('aria-label')).toBe('Assistant');
    });

    it('without a panel it is a plain input: no region, no disclosure attributes, open() does nothing', () => {
        const { fixture, input, panel } = make();
        const host = fixture.componentInstance as HostComponent;
        host.withPanel.set(false);
        fixture.detectChanges();
        expect(panel()).toBeNull();
        expect(input.hasAttribute('aria-expanded')).toBe(false);
        expect(input.hasAttribute('aria-controls')).toBe(false);
        input.dispatchEvent(new Event('focus'));
        fixture.detectChanges();
        expect(host.focuses).toBe(1);
        const bar = fixture.debugElement.children
            .map(child => child.componentInstance as unknown)
            .find((c): c is LibCommandBarComponent => c instanceof LibCommandBarComponent)!;
        bar.open();
        expect(bar.expanded()).toBe(false);
    });

    it('emits inputFocus even when autoExpand is off', () => {
        const { fixture, input, panel } = make();
        const host = fixture.componentInstance as HostComponent;
        host.autoExpand.set(false);
        fixture.detectChanges();

        input.dispatchEvent(new Event('focus'));
        fixture.detectChanges();

        // The host learns about the focus; the bar's own panel stays shut —
        // that is what lets a host own a second, focus-opened surface.
        expect(host.focuses).toBe(1);
        expect(panel().hidden).toBe(true);
    });

    it('Escape collapses the panel and is consumed', () => {
        const { fixture, input, panel } = make();
        input.dispatchEvent(new Event('focus'));
        fixture.detectChanges();
        const escape = new KeyboardEvent('keydown', {
            key: 'Escape',
            bubbles: true,
            cancelable: true,
        });
        input.dispatchEvent(escape);
        fixture.detectChanges();
        expect(panel().hidden).toBe(true);
        expect(escape.defaultPrevented).toBe(true);
    });

    it('submits the value on Enter without collapsing', () => {
        const { fixture, input, panel } = make();
        input.dispatchEvent(new Event('focus'));
        input.value = 'coffee';
        input.dispatchEvent(new Event('input'));
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        fixture.detectChanges();
        expect(fixture.componentInstance.submitted).toEqual(['coffee']);
        expect(fixture.componentInstance.query()).toBe('coffee');
        expect(panel().hidden).toBe(false);
    });

    it('collapses on outside pointerdown, stays open for panel interaction', () => {
        const { fixture, input, panel } = make();
        input.dispatchEvent(new Event('focus'));
        fixture.detectChanges();

        // Pointerdown inside the panel keeps it open.
        fixture.nativeElement
            .querySelector('.prompt')!
            .dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        fixture.detectChanges();
        expect(panel().hidden).toBe(false);

        // Pointerdown outside closes.
        fixture.nativeElement
            .querySelector('.outside')!
            .dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        fixture.detectChanges();
        expect(panel().hidden).toBe(true);
    });
});
