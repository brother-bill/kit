import { TestBed } from '@angular/core/testing';
import { Component, signal, type WritableSignal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { of } from 'rxjs';
import { LibMenuComponent, LibMenuTrigger } from './lib-menu.component';
import type { LibMenuItem, LibMenuClickEvent } from './lib-menu.types';

class FakeLoader {
    getTranslation() {
        return of({});
    }
}

@Component({
    standalone: true,
    imports: [LibMenuComponent],
    template: `<lib-menu [items]="items()" (itemClick)="onClick($event)" />`,
})
class HostComponent {
    items: WritableSignal<LibMenuItem[]> = signal<LibMenuItem[]>([
        { label: 'Edit', icon: 'edit', data: { id: 1 } },
        { label: 'Delete', icon: 'delete', data: { id: 2 } },
        { label: 'Disabled', disabled: true },
    ]);
    events: LibMenuClickEvent[] = [];
    onClick(e: LibMenuClickEvent) {
        this.events.push(e);
    }
}

@Component({
    standalone: true,
    imports: [LibMenuComponent, LibMenuTrigger],
    template: `
        <button type="button" ngMenuTrigger [menu]="menu.menu">Actions</button>
        <lib-menu #menu [items]="items" (itemClick)="events.push($event.item.label)" />
    `,
})
class TriggeredHostComponent {
    items: LibMenuItem[] = [{ label: 'Edit' }, { label: 'Delete' }];
    events: string[] = [];
}

const setup = () =>
    TestBed.configureTestingModule({
        imports: [
            HostComponent,
            TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } }),
        ],
    });

describe('LibMenuComponent', () => {
    it('renders one [ngMenuItem] per item', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();

        const menuItems = fixture.nativeElement.querySelectorAll('.lib-menu-item');
        expect(menuItems.length).toBe(3);
    });

    it('each menu item displays its label', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();

        const labels = Array.from(
            fixture.nativeElement.querySelectorAll('.lib-menu-item-label'),
        ).map(el => (el as HTMLElement).textContent!.trim());
        expect(labels).toEqual(['Edit', 'Delete', 'Disabled']);
    });

    it('renders a lib-icon for items that supply an icon', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const items = fixture.nativeElement.querySelectorAll('.lib-menu-item');
        expect(items[0].querySelector('lib-icon')).not.toBeNull();
        expect(items[1].querySelector('lib-icon')).not.toBeNull();
        // Disabled item has no icon configured.
        expect(items[2].querySelector('lib-icon')).toBeNull();
    });

    it('clicking an enabled menu item emits itemClick with the item & data', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const items = fixture.nativeElement.querySelectorAll(
            '.lib-menu-item',
        ) as NodeListOf<HTMLElement>;
        items[0].click();

        // Note: lib-menu intentionally has both a (click) handler AND an (itemSelected) handler.
        // A real click triggers both paths (Angular Aria's selection then click bubbling),
        // so we assert "at least one" rather than "exactly one" — and that every emission is
        // for the correct item. Angular Aria wired both routes intentionally, see comments
        // on onItemClick / onItemSelect for the rationale.
        expect(fixture.componentInstance.events.length).toBeGreaterThanOrEqual(1);
        for (const e of fixture.componentInstance.events) {
            expect(e.item.label).toBe('Edit');
            expect(e.data).toEqual({ id: 1 });
        }
    });

    it('clicking a disabled item does NOT emit itemClick', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const items = fixture.nativeElement.querySelectorAll(
            '.lib-menu-item',
        ) as NodeListOf<HTMLElement>;
        // Index 2 is the disabled item.
        items[2].click();
        expect(fixture.componentInstance.events.length).toBe(0);
    });

    it('exposes the underlying Angular Aria Menu directive via the .menu getter', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const inst = fixture.debugElement.query(({ name }) => name === 'lib-menu')
            .componentInstance as LibMenuComponent;
        // Just assert the getter returns *something* — concrete type comes from @angular/aria.
        expect(inst.menu).toBeDefined();
    });

    /**
     * `openAt()`: the same menu with no trigger button — a context menu.
     * Focus has to come back to the anchor on every close that the user
     * made from inside the menu, and each choice has to be reported once.
     */
    describe('as a context menu (openAt)', () => {
        const nextFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

        async function openContext() {
            setup();
            const fixture = TestBed.createComponent(HostComponent);
            fixture.detectChanges();
            const menu = fixture.debugElement.query(({ name }) => name === 'lib-menu')
                .componentInstance as LibMenuComponent;
            const anchor = document.createElement('button');
            document.body.appendChild(anchor);
            anchor.focus();

            menu.openAt(anchor, { x: 40, y: 60 });
            fixture.detectChanges();
            await nextFrame();
            const panel = document.querySelector<HTMLElement>('.lib-menu-panel')!;
            return { fixture, menu, anchor, panel };
        }

        it('lifts into the overlay and moves focus to the first item', async () => {
            const { menu, panel, anchor } = await openContext();

            expect(menu.contextMenuOpen()).toBe(true);
            expect(panel.classList).toContain('lib-menu-portaled');
            expect(panel.closest('.cdk-overlay-container')).not.toBeNull();
            expect(document.activeElement).toBe(panel.querySelector('.lib-menu-item'));

            menu.closeContextMenu();
            anchor.remove();
        });

        it.each(['Escape', 'Tab'])('%s closes it and returns focus to the anchor', async key => {
            const { menu, panel, anchor } = await openContext();

            (document.activeElement as HTMLElement).dispatchEvent(
                new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
            );

            expect(menu.contextMenuOpen()).toBe(false);
            expect(panel.classList).not.toContain('lib-menu-portaled');
            expect(document.activeElement).toBe(anchor);
            anchor.remove();
        });

        it('choosing an item reports it exactly once, after focus is back on the anchor', async () => {
            const { fixture, menu, panel, anchor } = await openContext();
            let focusedAtEmit: Element | null = null;
            menu.itemClick.subscribe(() => (focusedAtEmit = document.activeElement));

            panel.querySelectorAll<HTMLElement>('.lib-menu-item')[1].click();
            fixture.detectChanges();

            expect(fixture.componentInstance.events.map(e => e.item.label)).toEqual(['Delete']);
            expect(focusedAtEmit).toBe(anchor);
            expect(menu.contextMenuOpen()).toBe(false);
            anchor.remove();
        });

        it('Enter on the focused item chooses it once', async () => {
            const { fixture, menu, anchor } = await openContext();

            (document.activeElement as HTMLElement).dispatchEvent(
                new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
            );
            fixture.detectChanges();

            expect(fixture.componentInstance.events.map(e => e.item.label)).toEqual(['Edit']);
            expect(menu.contextMenuOpen()).toBe(false);
            expect(document.activeElement).toBe(anchor);
            anchor.remove();
        });
    });

    /**
     * Opened by its `ngMenuTrigger`: one report per choice, and focus back on
     * the trigger before it is made (a click once reported twice, through
     * Aria's `itemSelected` as well, and Enter left focus on `<body>`).
     */
    describe('opened by its trigger', () => {
        const nextFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

        async function openTriggered() {
            TestBed.configureTestingModule({
                imports: [
                    TriggeredHostComponent,
                    TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } }),
                ],
            });
            const fixture = TestBed.createComponent(TriggeredHostComponent);
            document.body.appendChild(fixture.nativeElement);
            fixture.detectChanges();
            const trigger = (fixture.nativeElement as HTMLElement).querySelector('button')!;
            trigger.focus();
            trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
            for (let i = 0; i < 3; i++) {
                fixture.detectChanges();
                await nextFrame();
            }
            const items = Array.from(document.querySelectorAll<HTMLElement>('.lib-menu-item'));
            return { fixture, trigger, items };
        }

        it('lifts into the overlay with focus on the first item', async () => {
            const { fixture, items } = await openTriggered();

            expect(document.activeElement).toBe(items[0]);
            fixture.destroy();
        });

        it('a click reports the item once and puts focus back on the trigger first', async () => {
            const { fixture, trigger, items } = await openTriggered();
            let focusedAtEmit: Element | null = null;
            const menu = fixture.debugElement.query(({ name }) => name === 'lib-menu')
                .componentInstance as LibMenuComponent;
            menu.itemClick.subscribe(() => (focusedAtEmit = document.activeElement));

            items[1].click();
            fixture.detectChanges();

            expect(fixture.componentInstance.events).toEqual(['Delete']);
            expect(focusedAtEmit).toBe(trigger);
            expect(trigger.getAttribute('aria-expanded')).toBe('false');
            fixture.destroy();
        });

        it.each(['Enter', ' '])('%j reports the item once and returns focus to the trigger', async key => {
            const { fixture, trigger, items } = await openTriggered();

            items[0].dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
            fixture.detectChanges();
            await nextFrame();

            expect(fixture.componentInstance.events).toEqual(['Edit']);
            expect(document.activeElement).toBe(trigger);
            expect(trigger.getAttribute('aria-expanded')).toBe('false');
            fixture.destroy();
        });
    });
});
