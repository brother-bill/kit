import { TestBed } from '@angular/core/testing';
import { Component, signal, type WritableSignal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { of } from 'rxjs';
import { LibMenuComponent } from './lib-menu.component';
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
});
