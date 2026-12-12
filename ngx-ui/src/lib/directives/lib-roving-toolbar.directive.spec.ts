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

@Component({
    imports: [LibRovingToolbarDirective, LibRovingToolbarItemDirective],
    template: `
        <div libRovingToolbar orientation="vertical" [wrap]="false" aria-label="Column">
            <button libRovingToolbarItem type="button" id="first">First</button>
            <div class="card">
                <button libRovingToolbarItem type="button" id="second">Second</button>
            </div>
            <button libRovingToolbarItem type="button" id="third">Third</button>
        </div>
    `,
})
class VerticalHostComponent {}

describe('LibRovingToolbarDirective, vertical and unwrapped', () => {
    let fixture: ComponentFixture<VerticalHostComponent>;

    const el = (id: string): HTMLButtonElement =>
        fixture.nativeElement.querySelector(`#${id}`) as HTMLButtonElement;

    /** Press `key` on the focused element; true when the toolbar took it. */
    const press = (key: string): boolean => {
        const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
        (document.activeElement as HTMLElement).dispatchEvent(event);
        return event.defaultPrevented;
    };

    beforeEach(async () => {
        await TestBed.configureTestingModule({ imports: [VerticalHostComponent] }).compileComponents();
        fixture = TestBed.createComponent(VerticalHostComponent);
        fixture.detectChanges();
        await fixture.whenStable();
        document.body.appendChild(fixture.nativeElement);
    });

    it('says its orientation and keeps one tab stop', () => {
        const toolbar = fixture.nativeElement.querySelector('[libRovingToolbar]');
        expect(toolbar?.getAttribute('aria-orientation')).toBe('vertical');
        expect([el('first'), el('second'), el('third')].map(b => b.tabIndex)).toEqual([0, -1, -1]);
    });

    it('steps with ArrowUp and ArrowDown, and leaves Left and Right alone', () => {
        el('first').focus();
        expect(press('ArrowDown')).toBe(true);
        expect(document.activeElement?.id).toBe('second');
        expect(el('second').tabIndex).toBe(0);
        expect(press('ArrowRight')).toBe(false);
        expect(press('ArrowLeft')).toBe(false);
        expect(document.activeElement?.id).toBe('second');
        expect(press('ArrowUp')).toBe(true);
        expect(document.activeElement?.id).toBe('first');
    });

    it('stops at the ends without wrapping, and leaves that arrow unhandled', () => {
        el('first').focus();
        expect(press('ArrowUp')).toBe(false);
        expect(document.activeElement?.id).toBe('first');
        el('third').focus();
        expect(press('ArrowDown')).toBe(false);
        expect(document.activeElement?.id).toBe('third');
        expect(press('Home')).toBe(true);
        expect(document.activeElement?.id).toBe('first');
        expect(press('End')).toBe(true);
        expect(document.activeElement?.id).toBe('third');
    });
});
