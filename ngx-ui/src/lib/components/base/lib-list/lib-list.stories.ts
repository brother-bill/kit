import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import {
    LibListComponent,
    LibListItemDirective,
    LibListItemIconDirective,
} from './lib-list.component';
import { LibIconComponent } from '../lib-icon/lib-icon.component';

/**
 * `lib-list` is a themed list container (`role="list"`). Rows carry `libListItem`
 * (`<a>`, `<button>`, or `<div>`); `libListItemIcon` slots a leading icon.
 * Internal to ngx-ui: `lib-sidenav-nav` renders its rows with it.
 */
const meta: Meta<LibListComponent> = {
    title: 'Base/List',
    component: LibListComponent,
    tags: ['autodocs'],
    decorators: [
        moduleMetadata({
            imports: [
                LibListComponent,
                LibListItemDirective,
                LibListItemIconDirective,
                LibIconComponent,
            ],
        }),
    ],
    render: () => ({
        template: `
            <lib-list style="max-width: 360px;">
                <button libListItem type="button">
                    <lib-icon libListItemIcon name="account_balance" />
                    Checking
                </button>
                <button libListItem type="button">
                    <lib-icon libListItemIcon name="savings" />
                    Savings
                </button>
                <button libListItem type="button">
                    <lib-icon libListItemIcon name="credit_card" />
                    Credit card
                </button>
            </lib-list>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibListComponent>;

export const Default: Story = {};

export const PlainItems: Story = {
    render: () => ({
        template: `
            <lib-list style="max-width: 360px;">
                <div libListItem>First item</div>
                <div libListItem>Second item</div>
                <div libListItem>Third item</div>
            </lib-list>
        `,
    }),
};
