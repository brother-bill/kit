import { TestBed } from '@angular/core/testing';
import { Component, signal, type WritableSignal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { describe, it, expect } from 'vitest';
import { TranslateModule, TranslateLoader, TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { LibSidenavNavComponent } from './lib-sidenav-nav.component';
import type {
    LibSidenavNavSection,
    LibSidenavNavItem,
    LibSidenavNavClickEvent,
} from './lib-sidenav-nav.types';

class FakeLoader {
    getTranslation() {
        return of({
            a11y: {
                sidenav_navigation_label: 'Primary',
                more_options_for: 'More options for {{label}}',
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

@Component({
    standalone: true,
    imports: [LibSidenavNavComponent],
    template: `
        <lib-sidenav-nav
            [sections]="sections()"
            [trackBy]="trackBy"
            [itemTrailingTemplate]="itemTpl"
            [sectionTrailingTemplate]="sectionTpl" />
        <ng-template #itemTpl let-item>
            <span class="test-item-trailing">{{ item.label }}!</span>
        </ng-template>
        <ng-template #sectionTpl let-section>
            <span class="test-section-trailing">{{ section.title }}!</span>
        </ng-template>
    `,
})
class TemplatesHostComponent {
    sections: WritableSignal<LibSidenavNavSection[]> = signal<LibSidenavNavSection[]>([]);
    trackByCalls: string[] = [];
    trackBy = (item: LibSidenavNavItem, index: number): string => {
        const id = `custom-${item.label}-${index}`;
        this.trackByCalls.push(id);
        return id;
    };
}

const setup = () => {
    TestBed.configureTestingModule({
        imports: [
            HostComponent,
            TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } }),
        ],
        providers: [provideRouter([])],
    });
    TestBed.inject(TranslateService).use('en').subscribe();
};

// Every rendered list directly owns rows, and controls never become listitems.
const expectListOwnership = (root: HTMLElement, rowCount: number) => {
    const lists = root.querySelectorAll<HTMLElement>('lib-list');
    expect(lists.length).toBeGreaterThan(0);
    const rows = [...lists].flatMap(list => {
        expect(list.getAttribute('role')).toBe('list');
        return [...list.children];
    });
    expect(rows.length).toBe(rowCount);
    for (const row of rows) {
        expect(row.tagName).toBe('DIV');
        expect(row.getAttribute('role')).toBe('listitem');
        expect(row.querySelector('[role="listitem"]')).toBeNull();
    }
    for (const control of root.querySelectorAll('lib-list button, lib-list a')) {
        expect(control.getAttribute('role')).toBeNull();
        expect(control.closest('[role="listitem"]')?.parentElement?.tagName).toBe('LIB-LIST');
    }
};

describe('LibSidenavNavComponent', () => {
    it('renders a lib-list button per item for a non-route section', () => {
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

        const buttons = fixture.nativeElement.querySelectorAll('lib-list button[libListItem]');
        expect(buttons.length).toBe(2);
        expectListOwnership(fixture.nativeElement, 2);
        for (const button of buttons as NodeListOf<HTMLButtonElement>) {
            expect(button.type).toBe('button');
            expect(button.disabled).toBe(false);
            expect(button.tabIndex).toBe(0);
            expect(button.textContent.trim()).toMatch(/Settings|Help/);
        }
    });

    it('renders <a libListItem> with [routerLink] when items have routes', () => {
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

        const links = fixture.nativeElement.querySelectorAll('lib-list a[libListItem]');
        expect(links.length).toBe(2);
        // Angular's RouterLink writes the resolved href onto the anchor.
        expectListOwnership(fixture.nativeElement, 2);
        for (const [index, link] of [...(links as NodeListOf<HTMLAnchorElement>)].entries()) {
            expect(link.getAttribute('href')).toBe(['/home', '/about'][index]);
            expect(link.tabIndex).toBe(0);
            expect(link.textContent.trim()).toBe(['Home', 'About'][index]);
        }
    });

    it('renders a railLabel as a second, rail-only label beside the full one', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.sections.set([
            {
                items: [
                    { label: 'Manage Connections', railLabel: 'Connections', icon: 'cable' },
                    { label: 'Settings', icon: 'settings' },
                ],
            },
            {
                title: 'Closed Accounts',
                railTitle: 'Closed',
                icon: 'archive',
                isCollapsible: true,
                items: [],
            },
        ]);
        fixture.detectChanges();

        const [withRail, plain] = Array.from(
            fixture.nativeElement.querySelectorAll(
                'button[libListItem]',
            ) as NodeListOf<HTMLElement>,
        );
        const full = withRail.querySelector('.lib-sidenav-nav-label--has-rail');
        const short = withRail.querySelector('.lib-sidenav-nav-label--rail');
        expect(full?.textContent.trim()).toBe('Manage Connections');
        expect(short?.textContent.trim()).toBe('Connections');
        // Items without a short form render a single, unmarked label.
        expect(plain.querySelectorAll('.lib-sidenav-nav-item-label').length).toBe(1);
        expect(plain.querySelector('.lib-sidenav-nav-label--has-rail')).toBeNull();

        const title = fixture.nativeElement.querySelector('.lib-sidenav-nav-expansion-title');
        expect(title.querySelector('.lib-sidenav-nav-label--has-rail')?.textContent?.trim()).toBe(
            'Closed Accounts',
        );
        expect(title.querySelector('.lib-sidenav-nav-label--rail')?.textContent?.trim()).toBe(
            'Closed',
        );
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
            'lib-list button[libListItem]',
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

    it('owns expanded rows and presentation dividers while keeping sibling actions native', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        const checking: LibSidenavNavItem = {
            label: 'Checking',
            data: { id: 1 },
            secondaryActionIcon: 'more_vert',
            secondaryActionData: { kind: 'menu' },
        };
        fixture.componentInstance.sections.set([
            {
                title: 'Accounts',
                isCollapsible: true,
                items: [
                    { label: 'First subheader', isSubheader: true },
                    checking,
                    { label: 'Other accounts', isSubheader: true },
                    { label: 'Savings', disabled: true },
                ],
            },
        ]);
        fixture.detectChanges();
        const root: HTMLElement = fixture.nativeElement;
        root.querySelector<HTMLButtonElement>('.lib-expansion-panel__header')!.click();
        fixture.detectChanges();

        expectListOwnership(root, 3);
        const divider = root.querySelector('lib-list lib-divider')!;
        expect(divider.getAttribute('role')).toBe('separator');
        expect(divider.getAttribute('aria-orientation')).toBe('horizontal');
        expect(divider.parentElement?.getAttribute('role')).toBe('listitem');
        const primary = root.querySelector<HTMLButtonElement>('button[libListItem]')!;
        const secondary = root.querySelector<HTMLButtonElement>(
            '.lib-sidenav-nav-secondary-action',
        )!;
        expect(primary.parentElement).toBe(secondary.parentElement);
        expect(primary.contains(secondary)).toBe(false);
        expect(primary.textContent.trim()).toBe('Checking');
        expect(secondary.getAttribute('aria-label')).toBe('More options for Checking');
        for (const button of [primary, secondary]) {
            expect(button.type).toBe('button');
            expect(button.tabIndex).toBe(0);
            expect(button.disabled).toBe(false);
        }
        primary.click();
        secondary.click();
        expect(fixture.componentInstance.clicks).toEqual([
            { item: checking, data: checking.data },
            { item: checking, data: checking.secondaryActionData, isSecondaryAction: true },
        ]);
        const disabled = root.querySelectorAll<HTMLButtonElement>('button[libListItem]')[1];
        expect(disabled.disabled).toBe(true);
        disabled.click();
        expect(fixture.componentInstance.clicks.length).toBe(2);
    });

    it('uses the consumer trackBy for item identity, falling back to route then label+index', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();

        const navInst = fixture.debugElement.query(({ name }) => name === 'lib-sidenav-nav')
            .componentInstance as LibSidenavNavComponent;

        // No trackBy input: route wins, then label+index.
        expect(navInst.getItemTrackId({ label: 'Home', route: '/home' }, 0)).toBe('/home');
        expect(navInst.getItemTrackId({ label: 'Settings' }, 3)).toBe('Settings-3');

        const tplFixture = TestBed.createComponent(TemplatesHostComponent);
        tplFixture.componentInstance.sections.set([
            { title: 'Tools', items: [{ label: 'Settings', route: '/settings' }] },
        ]);
        tplFixture.detectChanges();
        const tplNav = tplFixture.debugElement.query(({ name }) => name === 'lib-sidenav-nav')
            .componentInstance as LibSidenavNavComponent;
        // Consumer identity wins over the route fallback.
        expect(tplNav.getItemTrackId({ label: 'Settings', route: '/settings' }, 0)).toBe(
            'custom-Settings-0',
        );
        expect(tplFixture.componentInstance.trackByCalls.length).toBeGreaterThan(0);
    });

    it('renders consumer trailing templates in the section header and item rows', async () => {
        setup();
        const fixture = TestBed.createComponent(TemplatesHostComponent);
        fixture.componentInstance.sections.set([
            {
                title: 'Accounts',
                isCollapsible: true,
                items: [{ label: 'Checking', icon: 'circle' }],
            },
        ]);
        fixture.detectChanges();

        // Section trailing template renders in the (always-visible) header.
        const sectionTrailing = fixture.nativeElement.querySelector(
            '.lib-sidenav-nav-section-trailing .test-section-trailing',
        ) as HTMLElement;
        expect(sectionTrailing).toBeTruthy();
        expect(sectionTrailing.textContent).toContain('Accounts!');

        // Item rows live in the lazily-rendered panel body; expand it.
        const header = fixture.nativeElement.querySelector(
            '.lib-expansion-panel__header',
        ) as HTMLButtonElement;
        header.click();
        fixture.detectChanges();

        const itemTrailing = fixture.nativeElement.querySelector(
            '.lib-sidenav-nav-item-trailing .test-item-trailing',
        ) as HTMLElement;
        expect(itemTrailing).toBeTruthy();
        expect(itemTrailing.textContent).toContain('Checking!');
    });

    it('renders no trailing wrapper when no templates are provided', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.sections.set([
            { title: 'Accounts', isCollapsible: true, items: [{ label: 'Checking' }] },
        ]);
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('.lib-sidenav-nav-section-trailing')).toBeNull();
    });
});
