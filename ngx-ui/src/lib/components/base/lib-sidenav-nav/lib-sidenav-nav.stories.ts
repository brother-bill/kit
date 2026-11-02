import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata, applicationConfig } from '@storybook/angular';
import { provideRouter } from '@angular/router';
import { LibSidenavNavComponent } from './lib-sidenav-nav.component';
import type { LibSidenavNavSection } from './lib-sidenav-nav.types';

/**
 * The navigation list rendered inside `lib-sidenav`. Sections are either route
 * links (`lib-list` + `routerLink`), action buttons, or collapsible
 * expansion-panel groups. Trailing content (amounts, counts, …) is supplied by
 * the consumer via `itemTrailingTemplate` / `sectionTrailingTemplate` — the
 * lib only reserves the layout column. Route links require a router, provided
 * here.
 */
const sections: LibSidenavNavSection[] = [
    {
        title: 'Navigation',
        items: [
            { label: 'Dashboard', icon: 'dashboard', route: '/dashboard', exact: true },
            { label: 'Transactions', icon: 'receipt_long', route: '/transactions' },
            { label: 'Reports', icon: 'bar_chart', route: '/reports' },
        ],
    },
    {
        title: 'Accounts',
        icon: 'account_balance',
        isCollapsible: true,
        data: { trailing: '$4,211' },
        items: [
            {
                label: 'Checking',
                icon: 'circle',
                data: { trailing: '$1,820' },
                secondaryActionIcon: 'more_vert',
            },
            { label: 'Savings', icon: 'circle', data: { trailing: '$2,390' } },
        ],
    },
    {
        items: [{ label: 'Add account', icon: 'add', data: { action: 'add' } }],
    },
];

const meta: Meta<LibSidenavNavComponent> = {
    title: 'Base/Sidenav Nav',
    component: LibSidenavNavComponent,
    tags: ['autodocs'],
    decorators: [
        moduleMetadata({ imports: [LibSidenavNavComponent] }),
        applicationConfig({ providers: [provideRouter([])] }),
    ],
    argTypes: {
        sections: { control: 'object', description: 'Navigation sections' },
    },
    args: { sections },
    render: args => ({
        props: args,
        template: `
            <nav aria-label="Primary" style="width: 280px;">
                <lib-sidenav-nav
                    [sections]="sections"
                    [itemTrailingTemplate]="itemTrailing"
                    [sectionTrailingTemplate]="sectionTrailing" />
            </nav>
            <ng-template #itemTrailing let-item>
                @if (item.data?.trailing) {
                <span style="color: var(--ui-success)">{{ item.data.trailing }}</span>
                }
            </ng-template>
            <ng-template #sectionTrailing let-section>
                @if (section.data?.trailing) {
                <span style="color: var(--ui-success)">{{ section.data.trailing }}</span>
                }
            </ng-template>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibSidenavNavComponent>;

export const Default: Story = {};

/**
 * The hover-revealed secondary action is overlaid on the item's right edge;
 * the item must reserve its footprint so the trailing content can never sit
 * under it (regression: trailing-text overlap at 272px sidenav width).
 */
export const SecondaryActionClearance: Story = {
    play: async ({ canvasElement }) => {
        const { expect, userEvent, waitFor } = await import('storybook/test');

        // Expand the collapsible "Accounts" section (collapsed by default).
        const header = canvasElement.querySelector<HTMLElement>(
            '.lib-sidenav-nav-expansion-header button, .lib-sidenav-nav-expansion-header [role="button"]',
        );
        if (header) await userEvent.click(header);

        await waitFor(
            () =>
                expect(
                    canvasElement.querySelector(
                        '.lib-sidenav-nav-item-container.has-secondary-action',
                    ),
                ).toBeTruthy(),
            { timeout: 3000 },
        );
        const container = canvasElement.querySelector<HTMLElement>(
            '.lib-sidenav-nav-item-container.has-secondary-action',
        )!;
        const trailing = container.querySelector<HTMLElement>('.lib-sidenav-nav-item-trailing')!;
        const action = container.querySelector<HTMLElement>('.lib-sidenav-nav-secondary-action')!;

        // The trailing box must end before the overlaid action button starts.
        await expect(trailing.getBoundingClientRect().right).toBeLessThanOrEqual(
            action.getBoundingClientRect().left,
        );

        // All trailing slots share one right-edge column, action button or not
        // ("Savings" has no secondary action). Collapsible rows only: route
        // links carry the slot too, hidden while their template draws nothing.
        const trailings = canvasElement.querySelectorAll<HTMLElement>(
            '.lib-sidenav-nav-item-container .lib-sidenav-nav-item-trailing',
        );
        await expect(trailings.length).toBeGreaterThan(1);
        const rightEdges = [...trailings].map(el => Math.round(el.getBoundingClientRect().right));
        await expect(new Set(rightEdges).size).toBe(1);

        // The header chevron is centered on the same axis as the action button.
        const chevron = canvasElement.querySelector<HTMLElement>(
            '.lib-sidenav-nav-expansion-header .lib-expansion-panel__chevron',
        )!;
        const chevronRect = chevron.getBoundingClientRect();
        const actionRect = action.getBoundingClientRect();
        await expect(
            Math.abs(
                (chevronRect.left + chevronRect.right) / 2 -
                    (actionRect.left + actionRect.right) / 2,
            ),
        ).toBeLessThanOrEqual(1);

        // The header's trailing slot lines up on the item trailing column too.
        const headerTrailing = canvasElement.querySelector<HTMLElement>(
            '.lib-sidenav-nav-section-trailing',
        )!;
        await expect(
            Math.abs(headerTrailing.getBoundingClientRect().right - rightEdges[0]),
        ).toBeLessThanOrEqual(1);
    },
};

export const ActionsOnly: Story = {
    args: {
        sections: [
            {
                title: 'Quick actions',
                items: [
                    { label: 'New transaction', icon: 'add', data: { action: 'new' } },
                    { label: 'Import', icon: 'upload', data: { action: 'import' } },
                    { label: 'Export', icon: 'download', data: { action: 'export' } },
                ],
            },
        ],
    },
};

/**
 * A route-backed two-level admin nav: `navLabel` names the list, every link
 * carries `aria-current="page"` while active, and a leaf item's `activeMatch`
 * keeps it lit while the page is filtered (query string and fragment ignored),
 * where `exact` would not. Attributes only, so no visual baseline.
 */
export const RouteBackedAdminNav: Story = {
    parameters: { vrt: { disable: true } },
    render: args => ({
        props: args,
        template: `
            <div style="width: 280px;">
                <lib-sidenav-nav [sections]="sections" navLabel="Administration" />
            </div>
        `,
    }),
    args: {
        sections: [
            {
                title: 'Administration',
                items: [
                    { label: 'Overview', icon: 'dashboard', route: '/admin', exact: true },
                    {
                        label: 'Users',
                        icon: 'group',
                        route: '/admin/users',
                        activeMatch: {
                            paths: 'exact',
                            queryParams: 'ignored',
                            fragment: 'ignored',
                            matrixParams: 'ignored',
                        },
                    },
                    { label: 'Audit log', icon: 'history', route: '/admin/audit' },
                ],
            },
        ],
    },
    play: async ({ canvasElement }) => {
        const { expect } = await import('storybook/test');
        const list = canvasElement.querySelector('lib-list');
        await expect(list?.getAttribute('aria-label')).toBe('Administration');
        const links = canvasElement.querySelectorAll('lib-list a[libListItem]');
        await expect(links.length).toBe(3);
        // Storybook's own URL matches no route: nothing claims to be the page.
        for (const link of links) {
            await expect(link.getAttribute('aria-current')).toBeNull();
        }
    },
};

/** Exercise divider ownership without changing the existing visual baselines. */
export const SubheaderDivider: Story = {
    parameters: { vrt: { disable: true } },
    args: {
        sections: sections.map(section =>
            section.isCollapsible
                ? {
                      ...section,
                      items: [
                          section.items[0],
                          { label: '', isSubheader: true },
                          ...section.items.slice(1),
                      ],
                  }
                : section,
        ),
    },
    play: SecondaryActionClearance.play,
};
