import { TestBed } from '@angular/core/testing';
import { Component, signal, type WritableSignal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { LibSidenavComponent } from './lib-sidenav.component';
import type { LibSidenavNavSection } from '../lib-sidenav-nav/lib-sidenav-nav.types';

@Component({
    standalone: true,
    imports: [LibSidenavComponent],
    template: `<lib-sidenav [opened]="opened()" (openedChange)="changes.push($event)" />`,
})
class HostComponent {
    opened: WritableSignal<boolean> = signal(false);
    changes: boolean[] = [];
}

@Component({
    standalone: true,
    imports: [LibSidenavComponent],
    template: `<lib-sidenav mode="side" [opened]="true" [rail]="rail()" [sections]="sections()" />`,
})
class RailHostComponent {
    rail: WritableSignal<boolean> = signal(true);
    sections: WritableSignal<LibSidenavNavSection[]> = signal<LibSidenavNavSection[]>([]);
}

@Component({
    standalone: true,
    imports: [LibSidenavComponent],
    template: `
        <lib-sidenav mode="side" [opened]="true" navLabel="admin.nav_label" [sections]="sections" />
    `,
})
class NavLabelHostComponent {
    sections: LibSidenavNavSection[] = [{ items: [{ label: 'Users', route: '/users' }] }];
}

@Component({
    standalone: true,
    imports: [LibSidenavComponent],
    template: `
        <lib-sidenav mode="side" [opened]="true" [contentLandmark]="landmark()">
            <p class="projected">Page</p>
        </lib-sidenav>
    `,
})
class ContentHostComponent {
    landmark: WritableSignal<boolean> = signal(true);
}

@Component({
    standalone: true,
    imports: [LibSidenavComponent],
    template: `
        <lib-sidenav
            #nav="libSidenav"
            [mode]="mode()"
            [opened]="false"
            [navLabel]="navLabel()"
            [autoFocus]="autoFocus()"
            [disableClose]="disableClose()">
            <div lib-sidenav-header><a href="/home" class="in-drawer-first">Home</a></div>
            <div lib-sidenav-footer>
                <button type="button" class="in-drawer">Logout</button>
                <button type="button" class="in-drawer-hidden" style="display: none">Hidden</button>
            </div>
            <button type="button" class="trigger" (click)="nav.toggle()">Menu</button>
            <button type="button" class="elsewhere">Elsewhere</button>
        </lib-sidenav>
    `,
})
class OverlayHostComponent {
    mode: WritableSignal<'over' | 'side'> = signal<'over' | 'side'>('over');
    navLabel: WritableSignal<string | null> = signal<string | null>(null);
    autoFocus: WritableSignal<boolean> = signal(true);
    disableClose: WritableSignal<boolean> = signal(false);
}

describe('LibSidenavComponent', () => {
    const make = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const sidenav = fixture.debugElement.query(({ name }) => name === 'lib-sidenav')
            .componentInstance as LibSidenavComponent;
        return { fixture, sidenav };
    };

    it('open() opens and emits openedChange(true)', () => {
        const { fixture, sidenav } = make();
        sidenav.open();
        fixture.detectChanges();
        expect(fixture.componentInstance.changes).toEqual([true]);
        // Drawer reflects open state.
        expect(
            (fixture.nativeElement.querySelector('.lib-sidenav') as HTMLElement).classList.contains(
                'is-open',
            ),
        ).toBe(true);
    });

    it('close() is a no-op when already closed (no duplicate emit)', () => {
        const { fixture, sidenav } = make();
        sidenav.close();
        fixture.detectChanges();
        expect(fixture.componentInstance.changes).toEqual([]);
    });

    it('toggle() flips open state and emits each change', () => {
        const { fixture, sidenav } = make();
        sidenav.toggle();
        sidenav.toggle();
        fixture.detectChanges();
        expect(fixture.componentInstance.changes).toEqual([true, false]);
    });

    it('is inert while closed, so Tab never reaches the off-screen drawer', () => {
        const { fixture, sidenav } = make();
        const drawer = fixture.nativeElement.querySelector('.lib-sidenav') as HTMLElement;
        expect(drawer.hasAttribute('inert')).toBe(true);
        sidenav.open();
        fixture.detectChanges();
        expect(drawer.hasAttribute('inert')).toBe(false);
        sidenav.close();
        fixture.detectChanges();
        expect(drawer.hasAttribute('inert')).toBe(true);
    });

    describe('overlay focus (over mode)', () => {
        let fixture: ReturnType<typeof TestBed.createComponent<OverlayHostComponent>>;
        const el = (selector: string) =>
            (fixture.nativeElement as HTMLElement).querySelector(selector) as HTMLElement;
        const sidenav = () =>
            fixture.debugElement.query(({ name }) => name === 'lib-sidenav')
                .componentInstance as LibSidenavComponent;

        beforeEach(() => {
            TestBed.configureTestingModule({ imports: [OverlayHostComponent] });
            fixture = TestBed.createComponent(OverlayHostComponent);
            document.body.append(fixture.nativeElement);
            fixture.detectChanges();
        });
        afterEach(() => (fixture.nativeElement as HTMLElement).remove());

        it('moves focus into the drawer on open and back to the trigger on close', () => {
            el('.trigger').focus();
            el('.trigger').click();
            fixture.detectChanges();
            expect(document.activeElement).toBe(el('.in-drawer-first'));

            sidenav().close();
            fixture.detectChanges();
            expect(document.activeElement).toBe(el('.trigger'));
        });

        it('closes on Escape, unless disableClose', () => {
            el('.trigger').focus();
            el('.trigger').click();
            fixture.detectChanges();
            el('.in-drawer-first').dispatchEvent(
                new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
            );
            fixture.detectChanges();
            expect(el('.lib-sidenav').classList.contains('is-open')).toBe(false);
            expect(document.activeElement).toBe(el('.trigger'));

            fixture.componentInstance.disableClose.set(true);
            el('.trigger').click();
            fixture.detectChanges();
            el('.in-drawer').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
            fixture.detectChanges();
            expect(el('.lib-sidenav').classList.contains('is-open')).toBe(true);
        });

        it('leaves focus where it went when the close came from elsewhere', () => {
            el('.trigger').focus();
            el('.trigger').click();
            fixture.detectChanges();
            el('.elsewhere').focus();
            sidenav().close();
            fixture.detectChanges();
            expect(document.activeElement).toBe(el('.elsewhere'));
        });

        it('leaves focus alone with autoFocus false', () => {
            fixture.componentInstance.autoFocus.set(false);
            fixture.detectChanges();
            el('.trigger').focus();
            el('.trigger').click();
            fixture.detectChanges();
            expect(document.activeElement).toBe(el('.trigger'));
        });

        describe('as a modal dialog', () => {
            const open = () => {
                el('.trigger').focus();
                el('.trigger').click();
                fixture.detectChanges();
            };
            const tab = (from: string, shiftKey = false) => {
                const event = new KeyboardEvent('keydown', {
                    key: 'Tab',
                    shiftKey,
                    bubbles: true,
                    cancelable: true,
                });
                el(from).dispatchEvent(event);
                return event;
            };

            it('makes the content under the backdrop inert only while open', () => {
                const main = el('.lib-sidenav-main-content');
                expect(main.hasAttribute('inert')).toBe(false);
                open();
                expect(main.hasAttribute('inert')).toBe(true);
                sidenav().close();
                fixture.detectChanges();
                expect(main.hasAttribute('inert')).toBe(false);
            });

            it('is a dialog with aria-modal and the nav\'s label only while open', () => {
                const drawer = el('aside.lib-sidenav');
                expect(drawer.getAttribute('role')).toBeNull();
                expect(drawer.hasAttribute('aria-modal')).toBe(false);
                open();
                expect(drawer.getAttribute('role')).toBe('dialog');
                expect(drawer.getAttribute('aria-modal')).toBe('true');
                // No ngx-translate in this suite: the lib's English default.
                expect(drawer.getAttribute('aria-label')).toBe('Navigation');

                fixture.componentInstance.navLabel.set('Admin menu');
                fixture.detectChanges();
                expect(drawer.getAttribute('aria-label')).toBe('Admin menu');

                sidenav().close();
                fixture.detectChanges();
                expect(drawer.getAttribute('role')).toBeNull();
                expect(drawer.hasAttribute('aria-label')).toBe(false);
            });

            it('wraps Tab from the last control to the first, and Shift+Tab back', () => {
                open();
                el('.in-drawer').focus();
                const forward = tab('.in-drawer');
                expect(forward.defaultPrevented).toBe(true);
                expect(document.activeElement).toBe(el('.in-drawer-first'));

                const backward = tab('.in-drawer-first', true);
                expect(backward.defaultPrevented).toBe(true);
                // Lands on Logout, not the display:none button after it.
                expect(document.activeElement).toBe(el('.in-drawer'));
            });

            it('leaves Tab alone between controls inside the drawer', () => {
                open();
                const event = tab('.in-drawer-first');
                expect(event.defaultPrevented).toBe(false);
                expect(document.activeElement).toBe(el('.in-drawer-first'));
            });

            it('is neither modal nor trapping in side mode', () => {
                fixture.componentInstance.mode.set('side');
                fixture.detectChanges();
                sidenav().open();
                fixture.detectChanges();
                const drawer = el('aside.lib-sidenav');
                expect(drawer.getAttribute('role')).toBeNull();
                expect(drawer.hasAttribute('aria-modal')).toBe(false);
                expect(el('.lib-sidenav-main-content').hasAttribute('inert')).toBe(false);
                el('.in-drawer').focus();
                expect(tab('.in-drawer').defaultPrevented).toBe(false);
            });
        });
    });

    it('exposes the documented input signals with sensible defaults', () => {
        const { sidenav } = make();
        expect(sidenav.mode()).toBe('over');
        expect(sidenav.opened()).toBe(false);
        expect(sidenav.position()).toBe('start');
        expect(sidenav.disableClose()).toBe(false);
        expect(sidenav.autoFocus()).toBe(true);
        expect(sidenav.fixedInViewport()).toBe(false);
        expect(sidenav.fixedTopGap()).toBe(0);
        expect(sidenav.fixedBottomGap()).toBe(0);
        expect(sidenav.sections()).toEqual([]);
        expect(sidenav.navLabel()).toBeNull();
    });

    it('renders the content in a <main> by default, and in a <div> without contentLandmark', () => {
        TestBed.configureTestingModule({ imports: [ContentHostComponent] });
        const fixture = TestBed.createComponent(ContentHostComponent);
        fixture.detectChanges();
        const el = fixture.nativeElement as HTMLElement;
        const region = () => el.querySelector('.lib-sidenav-main-content') as HTMLElement;
        expect(region().tagName).toBe('MAIN');
        expect(region().querySelector('.projected')?.textContent).toBe('Page');

        // Inside a page that already has its <main>: one landmark, not two.
        fixture.componentInstance.landmark.set(false);
        fixture.detectChanges();
        expect(region().tagName).toBe('DIV');
        expect(el.querySelector('main')).toBeNull();
        expect(region().querySelector('.projected')?.textContent).toBe('Page');
    });

    it('forwards navLabel to the inner nav as the route list\'s accessible name', () => {
        TestBed.configureTestingModule({
            imports: [NavLabelHostComponent],
            providers: [provideRouter([])],
        });
        const fixture = TestBed.createComponent(NavLabelHostComponent);
        fixture.detectChanges();
        const list = fixture.nativeElement.querySelector('lib-sidenav-nav lib-list');
        // No ngx-translate here: the key passes through unchanged.
        expect(list?.getAttribute('aria-label')).toBe('admin.nav_label');
    });

    void signal;

    describe('rail width from the rendered labels', () => {
        // jsdom does no layout, so scrollWidth is mocked per label text (px at
        // a 16px root). A `--has-rail` full label is display:none in rail
        // mode in a browser, which measures 0 — the mock mirrors that.
        let widths: Record<string, number>;

        beforeEach(() => {
            widths = {};
            vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockImplementation(function (
                this: Element,
            ) {
                if (this.classList.contains('lib-sidenav-nav-label--has-rail')) return 0;
                return widths[this.textContent.trim()] ?? 0;
            });
        });
        afterEach(() => vi.restoreAllMocks());

        const render = (sections: LibSidenavNavSection[], rail = true) => {
            TestBed.configureTestingModule({ imports: [RailHostComponent] });
            const fixture = TestBed.createComponent(RailHostComponent);
            fixture.componentInstance.rail.set(rail);
            fixture.componentInstance.sections.set(sections);
            fixture.detectChanges();
            TestBed.tick();
            const host = fixture.nativeElement.querySelector('lib-sidenav') as HTMLElement;
            const railWidth = () => host.style.getPropertyValue('--lib-sidenav-rail-width');
            return { fixture, railWidth };
        };

        const items = (...labels: string[]): LibSidenavNavSection[] => [
            { items: labels.map(label => ({ label, icon: 'home' })) },
        ];

        it('is the longest label plus 2rem of chrome', () => {
            widths = { Overview: 64, Transactions: 96 };
            const { railWidth } = render(items('Overview', 'Transactions'));
            // 96px = 6rem, + 2rem chrome.
            expect(railWidth()).toBe('8rem');
        });

        it('never drops below the 6.5rem floor', () => {
            widths = { Home: 16 };
            const { railWidth } = render(items('Home'));
            expect(railWidth()).toBe('6.5rem');
        });

        it('caps at the 9rem ceiling and names the overlong label once', () => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
            widths = { 'Administrar Conexiones': 160, Home: 16 };
            const { fixture, railWidth } = render(items('Administrar Conexiones', 'Home'));
            expect(railWidth()).toBe('9rem');
            expect(warn).toHaveBeenCalledTimes(1);
            expect(String(warn.mock.calls[0][0])).toContain('"Administrar Conexiones"');

            // A re-measure (new sections) does not repeat the warning.
            fixture.componentInstance.sections.set(items('Administrar Conexiones', 'Home', 'Away'));
            fixture.detectChanges();
            TestBed.tick();
            expect(warn).toHaveBeenCalledTimes(1);
        });

        it('measures the short railLabel, not the hidden full label', () => {
            widths = { 'Manage Connections': 140, Connections: 80 };
            const { railWidth } = render([
                {
                    items: [
                        { label: 'Manage Connections', railLabel: 'Connections', icon: 'cable' },
                    ],
                },
            ]);
            // 80px = 5rem, + 2rem.
            expect(railWidth()).toBe('7rem');
        });

        it('counts collapsible section titles, which stay visible in the rail', () => {
            widths = { Home: 16, Investments: 88 };
            const { railWidth } = render([
                ...items('Home'),
                { title: 'Investments', icon: 'trending_up', isCollapsible: true, items: [] },
            ]);
            expect(railWidth()).toBe('7.5rem');
        });

        it('re-measures when the sections change', () => {
            widths = { Home: 16, 'Account settings': 112 };
            const { fixture, railWidth } = render(items('Home'));
            expect(railWidth()).toBe('6.5rem');
            fixture.componentInstance.sections.set(items('Home', 'Account settings'));
            fixture.detectChanges();
            TestBed.tick();
            expect(railWidth()).toBe('9rem');
        });

        it('does not measure the full drawer, and measures once the rail opens', () => {
            widths = { Transactions: 96 };
            const { fixture, railWidth } = render(items('Transactions'), false);
            expect(railWidth()).toBe('');
            fixture.componentInstance.rail.set(true);
            fixture.detectChanges();
            TestBed.tick();
            expect(railWidth()).toBe('8rem');
        });

        it('renders rail labels on one line under the icon (no sr-only, no wrap class)', () => {
            const { fixture } = render(items('Overview'));
            const aside = fixture.nativeElement.querySelector('aside') as HTMLElement;
            expect(aside.classList.contains('lib-sidenav--rail')).toBe(true);
            const label = aside.querySelector('.lib-sidenav-nav-item-label') as HTMLElement;
            expect(label.textContent.trim()).toBe('Overview');
            expect(label.classList.contains('sr-only')).toBe(false);
        });
    });
});
