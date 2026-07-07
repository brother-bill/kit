import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata, applicationConfig } from '@storybook/angular';
import { provideRouter } from '@angular/router';
import { LibSidenavNavComponent } from './lib-sidenav-nav.component';
import type { LibSidenavNavSection } from './lib-sidenav-nav.types';

/**
 * The navigation list rendered inside `lib-sidenav`. Sections are either route
 * links (`lib-list` + `routerLink`), action buttons, or collapsible
 * expansion-panel groups with running balances. Route links require a router,
 * provided here.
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
        totalBalance: 4210.55,
        items: [
            {
                label: 'Checking',
                icon: 'circle',
                data: { balance: 1820.3 },
                secondaryActionIcon: 'more_vert',
            },
            { label: 'Savings', icon: 'circle', data: { balance: 2390.25 } },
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
    render: (args) => ({
        props: args,
        template: `
            <nav aria-label="Primary" style="width: 280px;">
                <lib-sidenav-nav [sections]="sections" />
            </nav>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibSidenavNavComponent>;

export const Default: Story = {};

/**
 * The hover-revealed secondary action is overlaid on the item's right edge;
 * the item must reserve its footprint so the balance text can never sit
 * under it (regression: balance overlap at 272px sidenav width).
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
        const balance = container.querySelector<HTMLElement>('.lib-sidenav-nav-item-balance')!;
        const action = container.querySelector<HTMLElement>('.lib-sidenav-nav-secondary-action')!;

        // The balance box must end before the overlaid action button starts.
        await expect(balance.getBoundingClientRect().right).toBeLessThanOrEqual(
            action.getBoundingClientRect().left,
        );

        // All balances share one right-edge column, action button or not
        // ("Savings" has no secondary action).
        const balances = canvasElement.querySelectorAll<HTMLElement>(
            '.lib-sidenav-nav-item-balance',
        );
        await expect(balances.length).toBeGreaterThan(1);
        const rightEdges = [...balances].map(el => Math.round(el.getBoundingClientRect().right));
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

        // The header total lines up on the item balance column too.
        const headerBalance = canvasElement.querySelector<HTMLElement>(
            '.lib-sidenav-nav-section-balance',
        )!;
        await expect(
            Math.abs(headerBalance.getBoundingClientRect().right - rightEdges[0]),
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
