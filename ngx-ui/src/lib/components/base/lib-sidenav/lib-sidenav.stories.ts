import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata, applicationConfig } from '@storybook/angular';
import { provideRouter } from '@angular/router';
import { LibSidenavComponent } from './lib-sidenav.component';
import { LibBtnDirective } from '../lib-button/lib-btn.directive';
import type { LibSidenavNavSection } from '../lib-sidenav-nav/lib-sidenav-nav.types';

/**
 * App-shell sidenav. `side` mode docks the drawer in-flow; `over` mode floats it
 * over the content with a backdrop. Sections render through `lib-sidenav-nav`
 * (route links and/or action buttons), and header/footer/toolbar slots are
 * projected. Route links need a router, provided here. The drawer is a `<main>`
 * + `<aside>` landmark pair, keeping the structure accessible.
 */
const sections: LibSidenavNavSection[] = [
    {
        title: 'Navigation',
        items: [
            { label: 'Dashboard', icon: 'dashboard', route: '/dashboard', exact: true },
            { label: 'Transactions', icon: 'receipt_long', route: '/transactions' },
            { label: 'Budgets', icon: 'savings', route: '/budgets' },
        ],
    },
    {
        title: 'Accounts',
        icon: 'account_balance',
        isCollapsible: true,
        totalBalance: 4210.55,
        items: [
            { label: 'Checking', icon: 'circle', data: { balance: 1820.3 } },
            { label: 'Savings', icon: 'circle', data: { balance: 2390.25 } },
        ],
    },
];

const meta: Meta<LibSidenavComponent> = {
    title: 'Base/Sidenav',
    component: LibSidenavComponent,
    tags: ['autodocs'],
    decorators: [
        moduleMetadata({ imports: [LibSidenavComponent, LibBtnDirective] }),
        applicationConfig({ providers: [provideRouter([])] }),
    ],
    argTypes: {
        mode: { control: 'inline-radio', options: ['over', 'push', 'side'] },
        opened: { control: 'boolean' },
        position: { control: 'inline-radio', options: ['start', 'end'] },
        rail: { control: 'boolean', description: 'Narrow icon+label rail variant' },
        sections: { control: 'object' },
    },
    args: { mode: 'side', opened: true, position: 'start', rail: false, sections },
    render: (args) => ({
        props: args,
        template: `
            <div style="height: 420px; border: 1px solid var(--ui-outline-variant, #ccc); border-radius: 8px; overflow: hidden;">
                <lib-sidenav
                    [mode]="mode"
                    [opened]="opened"
                    [position]="position"
                    [rail]="rail"
                    [sections]="sections">
                    <h2 lib-sidenav-header style="padding: 1rem; margin: 0;">tt-budget</h2>
                    <div lib-sidenav-footer style="padding: 1rem;">
                        <button libBtn="primary" appearance="text">Settings</button>
                    </div>
                    <section style="padding: 1.5rem;">
                        <h1>Main content</h1>
                        <p>Projected page content reflows beside the docked drawer.</p>
                    </section>
                </lib-sidenav>
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibSidenavComponent>;

export const SideMode: Story = {};

export const OverMode: Story = { args: { mode: 'over' } };

export const EndPosition: Story = { args: { position: 'end' } };
