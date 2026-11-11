import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { LibCommandBarComponent } from './lib-command-bar.component';

@Component({
    standalone: true,
    imports: [LibCommandBarComponent],
    template: `
        <button type="button" class="outside">outside</button>
        <lib-command-bar
            [(value)]="query"
            placeholder="Search… or ask AI"
            inputLabel="Search or ask AI"
            panelLabel="Assistant"
            [autoExpand]="autoExpand()"
            [withPanel]="withPanel()"
            (submitted)="submitted.push($event)"
            (expandedChange)="expansions.push($event)"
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
    expansions: boolean[] = [];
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
        const bar = fixture.debugElement.children
            .map(child => child.componentInstance as unknown)
            .find((c): c is LibCommandBarComponent => c instanceof LibCommandBarComponent)!;
        return { fixture, input, panel, bar };
    };

    it('expands on focus with valid textbox attributes and a labeled region', () => {
        const { fixture, input, panel } = make();
        expect(input.type).toBe('text');
        expect(input.getAttribute('role')).toBeNull();
        expect(input.getAttribute('aria-label')).toBe('Search or ask AI');
        expect(input.hasAttribute('aria-expanded')).toBe(false);
        expect(input.hasAttribute('aria-haspopup')).toBe(false);
        expect(input.getAttribute('aria-controls')).toBe(panel().id);
        expect(panel().hidden).toBe(true);
        input.dispatchEvent(new Event('focus'));
        fixture.detectChanges();
        expect(input.hasAttribute('aria-expanded')).toBe(false);
        expect(fixture.componentInstance.expansions).toEqual([true]);
        expect(panel().hidden).toBe(false);
        expect(input.getAttribute('aria-controls')).toBe(panel().id);
        expect(panel().getAttribute('role')).toBe('region');
        expect(panel().getAttribute('aria-label')).toBe('Assistant');
    });

    it('without a panel it is a plain textbox: no region or controls, open() does nothing', () => {
        const { fixture, input, panel, bar } = make();
        const host = fixture.componentInstance as HostComponent;
        host.withPanel.set(false);
        fixture.detectChanges();
        expect(panel()).toBeNull();
        expect(input.hasAttribute('aria-expanded')).toBe(false);
        expect(input.hasAttribute('aria-controls')).toBe(false);
        input.dispatchEvent(new Event('focus'));
        fixture.detectChanges();
        expect(host.focuses).toBe(1);
        bar.open();
        expect(bar.expanded()).toBe(false);
        expect(host.expansions).toEqual([]);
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

    it('opens explicitly without moving focus and emits only actual state changes', () => {
        const { fixture, input, panel, bar } = make();
        fixture.componentInstance.autoExpand.set(false);
        fixture.detectChanges();
        input.focus();
        input.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        fixture.detectChanges();
        expect(panel().hidden).toBe(true);
        expect(fixture.componentInstance.expansions).toEqual([]);

        bar.open();
        bar.open();
        fixture.detectChanges();
        expect(bar.expanded()).toBe(true);
        expect(panel().hidden).toBe(false);
        expect(document.activeElement).toBe(input);
        expect(input.hasAttribute('aria-expanded')).toBe(false);
        expect(input.getAttribute('aria-controls')).toBe(panel().id);
        expect(fixture.componentInstance.expansions).toEqual([true]);

        bar.close();
        bar.close();
        fixture.detectChanges();
        expect(panel().hidden).toBe(true);
        expect(document.activeElement).toBe(input);
        expect(fixture.componentInstance.expansions).toEqual([true, false]);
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
        const bubbled = vi.fn();
        fixture.nativeElement.addEventListener('keydown', bubbled);
        input.dispatchEvent(escape);
        fixture.detectChanges();
        expect(panel().hidden).toBe(true);
        expect(escape.defaultPrevented).toBe(true);
        expect(bubbled).not.toHaveBeenCalled();
        expect(fixture.componentInstance.expansions).toEqual([true, false]);

        // A closed bar leaves Escape available to a containing surface.
        const closedEscape = new KeyboardEvent('keydown', {
            key: 'Escape', bubbles: true, cancelable: true,
        });
        input.dispatchEvent(closedEscape);
        expect(closedEscape.defaultPrevented).toBe(false);
        expect(bubbled).toHaveBeenCalledOnce();
        expect(fixture.componentInstance.expansions).toEqual([true, false]);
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
        expect(fixture.componentInstance.expansions).toEqual([true]);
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
        expect(fixture.componentInstance.expansions).toEqual([true, false]);
    });
});

// LIB-26: the input has `outline: none` and the ring existed only under
// `.lib-command-bar--expanded`, so a bar that does not expand on focus
// (`autoExpand=false`, `withPanel=false`) showed no focus indicator at all.
describe('lib-command-bar focus ring', () => {
    const scss = readFileSync(join(__dirname, 'lib-command-bar.component.scss'), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:])\/\/[^\n]*/g, '$1')
        .replace(/\s+/g, ' ');
    const barBlock = /\.lib-command-bar__bar \{(.*?)\} \.lib-command-bar__input/.exec(scss)?.[1] ?? '';

    it('rings the bar while the input has focus, outside the --expanded rule', () => {
        const inputFocused = /&:has\(\.lib-command-bar__input:focus\) \{([^}]*)\}/.exec(barBlock)?.[1];
        expect(inputFocused).toBeDefined();
        expect(inputFocused).toContain('border-color: var(--ui-primary);');
        expect(inputFocused).toContain('box-shadow: 0 0 0 1px var(--ui-primary);');
        // forced-colors drops box-shadow; a transparent outline is painted there.
        expect(inputFocused).toContain('outline: 2px solid transparent;');
        // Its own top-level rule in the bar, not nested under the modifier.
        const expanded = /\.lib-command-bar--expanded & \{([^}]*)\}/.exec(barBlock)?.[1] ?? '';
        expect(expanded).not.toContain(':focus');
        expect(barBlock.indexOf('&:has(.lib-command-bar__input:focus)')).toBeLessThan(
            barBlock.indexOf('.lib-command-bar--expanded &'),
        );
    });
});
