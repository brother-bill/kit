import { TestBed } from '@angular/core/testing';
import { Component, signal, type WritableSignal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { describe, it, expect } from 'vitest';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { of } from 'rxjs';
import { LibSidenavNavComponent } from './lib-sidenav-nav.component';
import type { LibSidenavNavSection, LibSidenavNavClickEvent } from './lib-sidenav-nav.types';

class FakeLoader {
    getTranslation() {
        return of({
            a11y: {
                sidenav_navigation_label: 'Primary',
                more_options_for: 'More options for {{label}}',
                total_balance: 'Total {{amount}}',
            },
        });
    }
}

@Component({
    standalone: true,
    imports: [LibSidenavNavComponent],
    template: ` <lib-sidenav-nav [sections]="sections()" (itemClick)="onClick($event)" /> `,
})
class HostComponent {
    sections: WritableSignal<LibSidenavNavSection[]> = signal<LibSidenavNavSection[]>([]);
    clicks: LibSidenavNavClickEvent[] = [];
    onClick(e: LibSidenavNavClickEvent) {
        this.clicks.push(e);
    }
}

const setup = () =>
    TestBed.configureTestingModule({
        imports: [
            HostComponent,
            TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } }),
        ],
        providers: [provideRouter([])],
    });

describe('LibSidenavNavComponent', () => {
    it('renders an action-list button per item for a non-route section', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.sections.set([
            {
                title: 'Tools',
                items: [
                    { label: 'Settings', icon: 'settings' },
                    { label: 'Help', icon: 'help' },
                ],
            },
        ]);
        fixture.detectChanges();

        const buttons = fixture.nativeElement.querySelectorAll(
            'mat-action-list button[mat-list-item]',
        );
        expect(buttons.length).toBe(2);
    });

    it('renders <a mat-list-item> with [routerLink] when items have routes', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.sections.set([
            {
                title: 'Nav',
                items: [
                    { label: 'Home', route: '/home' },
                    { label: 'About', route: '/about' },
                ],
            },
        ]);
        fixture.detectChanges();

        const links = fixture.nativeElement.querySelectorAll('mat-nav-list a[mat-list-item]');
        expect(links.length).toBe(2);
        // Angular's RouterLink writes the resolved href onto the anchor.
        expect((links[0] as HTMLAnchorElement).getAttribute('href')).toBe('/home');
    });

    it('emits itemClick with the item & data when an action button is clicked', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.sections.set([
            {
                title: 'Tools',
                items: [{ label: 'Settings', data: { id: 42 } }],
            },
        ]);
        fixture.detectChanges();

        const button = fixture.nativeElement.querySelector(
            'mat-action-list button[mat-list-item]',
        ) as HTMLButtonElement;
        button.click();

        expect(fixture.componentInstance.clicks.length).toBe(1);
        expect(fixture.componentInstance.clicks[0].item.label).toBe('Settings');
        expect(fixture.componentInstance.clicks[0].data).toEqual({ id: 42 });
        expect(fixture.componentInstance.clicks[0].isSecondaryAction).toBeUndefined();
    });

    it('does not emit itemClick when a disabled item is clicked', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.sections.set([
            {
                title: 'Tools',
                items: [{ label: 'Settings', disabled: true }],
            },
        ]);
        fixture.detectChanges();

        // Bypass HTML disabled attribute by invoking the method directly — disabled buttons
        // can still be programmatically activated via assistive tech in some flows, and the
        // component itself must guard against emitting.
        const navInst = fixture.debugElement.query(({ name }) => name === 'lib-sidenav-nav')
            .componentInstance as LibSidenavNavComponent;
        navInst.onItemClick({ label: 'Settings', disabled: true });
        expect(fixture.componentInstance.clicks.length).toBe(0);
    });

    it('onSecondaryActionClick emits with isSecondaryAction=true and prefers secondaryActionData', () => {
        // We can't render isCollapsible sections (mat-expansion-panel needs @angular/animations,
        // which isn't installed). Instead, verify the component method's contract directly.
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.sections.set([{ title: 'Empty', items: [] }]);
        fixture.detectChanges();

        const navInst = fixture.debugElement.query(({ name }) => name === 'lib-sidenav-nav')
            .componentInstance as LibSidenavNavComponent;

        const stopPropagation = (() => {
            let called = false;
            return Object.assign(
                () => {
                    called = true;
                },
                {
                    wasCalled: () => called,
                },
            );
        })();
        const fakeEvent = { stopPropagation } as unknown as MouseEvent;
        navInst.onSecondaryActionClick(fakeEvent, {
            label: 'Checking',
            secondaryActionIcon: 'more_vert',
            secondaryActionData: { kind: 'menu' },
            data: { id: 1 },
        });

        expect(stopPropagation.wasCalled()).toBe(true);
        expect(fixture.componentInstance.clicks.length).toBe(1);
        expect(fixture.componentInstance.clicks[0].isSecondaryAction).toBe(true);
        // secondaryActionData takes priority over data
        expect(fixture.componentInstance.clicks[0].data).toEqual({ kind: 'menu' });
    });
});
