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
