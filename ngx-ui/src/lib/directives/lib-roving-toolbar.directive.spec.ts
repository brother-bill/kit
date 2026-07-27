import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { Component } from '@angular/core';
import { describe, it, expect, beforeEach } from 'vitest';
import {
    LibRovingToolbarDirective,
    LibRovingToolbarItemDirective,
} from './lib-roving-toolbar.directive';

/**
 * Regression spec for the category-carousel arrow-key bug: Angular Aria's
 * toolbar desyncs its roving state when a widget is focused externally
 * (hover-card focus restore, programmatic focus). This directive must keep
 * traversal anchored to the ACTUALLY focused item, with items nested in
 * section wrappers.
 */
@Component({
    imports: [LibRovingToolbarDirective, LibRovingToolbarItemDirective],
    template: `
        <div libRovingToolbar aria-label="Probe">
            <div class="section">
                <button libRovingToolbarItem type="button" id="fast-food">Fast Food</button>
                <button libRovingToolbarItem type="button" id="coffee">Coffee</button>
            </div>
            <div class="section">
                <button libRovingToolbarItem type="button" id="gas">Gas</button>
                <button libRovingToolbarItem type="button" id="transit">Transit</button>
            </div>
            <div class="section">
                <button libRovingToolbarItem type="button" id="vacation">Vacation Fund</button>
            </div>
        </div>
    `,
})
class HostComponent {}

describe('LibRovingToolbarDirective', () => {
    let fixture: ComponentFixture<HostComponent>;

    const el = (id: string): HTMLButtonElement =>
        fixture.nativeElement.querySelector(`#${id}`) as HTMLButtonElement;

    const press = (key: string): void => {
        const active = document.activeElement as HTMLElement;
        active.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    };

    beforeEach(async () => {
        await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
        fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        await fixture.whenStable();
        document.body.appendChild(fixture.nativeElement);
    });

    it('sets role=toolbar and exactly one tab stop (the first item)', () => {
        const toolbar = fixture.nativeElement.querySelector('[libRovingToolbar]');
        expect(toolbar?.getAttribute('role')).toBe('toolbar');
        expect(el('fast-food').tabIndex).toBe(0);
        for (const id of ['coffee', 'gas', 'transit', 'vacation']) {
            expect(el(id).tabIndex).toBe(-1);
        }
    });

    it('traverses document order across section wrappers, wrapping at the ends', () => {
        el('fast-food').focus();
        const seen: string[] = [];
        for (let i = 0; i < 6; i++) {
            seen.push(document.activeElement?.id ?? '?');
            press('ArrowRight');
        }
        expect(seen).toEqual(['fast-food', 'coffee', 'gas', 'transit', 'vacation', 'fast-food']);
    });

    it('re-anchors to an EXTERNALLY focused item (the Aria toolbar desync bug)', () => {
        // Simulate the hover card restoring focus mid-rail after a pin/close.
        el('transit').focus();
        expect(el('transit').tabIndex).toBe(0);

        press('ArrowLeft');
        expect(document.activeElement?.id).toBe('gas');
        press('ArrowLeft');
        expect(document.activeElement?.id).toBe('coffee');
    });

    it('ArrowLeft from the first item wraps to the last', () => {
        el('fast-food').focus();
        press('ArrowLeft');
        expect(document.activeElement?.id).toBe('vacation');
    });

    it('Home and End jump to the edges', () => {
        el('gas').focus();
        press('End');
        expect(document.activeElement?.id).toBe('vacation');
        press('Home');
        expect(document.activeElement?.id).toBe('fast-food');
    });
});
