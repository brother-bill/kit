import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import {
    LibListComponent,
    LibListItemDirective,
    LibListItemIconDirective,
    LibListItemTextDirective,
    LibListItemTitleDirective,
    LibListItemLineDirective,
    LibListItemMetaDirective,
} from './lib-list.component';
import { LibIconComponent } from '../lib-icon/lib-icon.component';

/**
 * `lib-list` is a themed list container (`role="list"`). Rows carry `libListItem`
 * (`<a>`, `<button>`, or `<div>`); the marker directives slot a leading icon,
 * stacked title/line text, and trailing meta content.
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
                LibListItemTextDirective,
                LibListItemTitleDirective,
                LibListItemLineDirective,
                LibListItemMetaDirective,
                LibIconComponent,
            ],
        }),
    ],
    render: () => ({
        template: `
            <lib-list style="max-width: 360px;">
                <button libListItem type="button">
                    <lib-icon libListItemIcon name="account_balance" />
                    <span libListItemText>
                        <span libListItemTitle>Checking</span>
                        <span libListItemLine>Acme Bank</span>
                    </span>
                    <span libListItemMeta>$1,820.30</span>
                </button>
                <button libListItem type="button">
                    <lib-icon libListItemIcon name="savings" />
                    <span libListItemText>
                        <span libListItemTitle>Savings</span>
                        <span libListItemLine>Acme Bank</span>
                    </span>
                    <span libListItemMeta>$2,390.25</span>
                </button>
                <button libListItem type="button">
                    <lib-icon libListItemIcon name="credit_card" />
                    <span libListItemText>
                        <span libListItemTitle>Credit card</span>
                        <span libListItemLine>Visa ••12</span>
                    </span>
                    <span libListItemMeta>-$412.10</span>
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
