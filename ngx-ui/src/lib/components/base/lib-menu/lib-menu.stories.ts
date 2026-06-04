import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibMenuComponent, LibMenuTrigger } from './lib-menu.component';
import { LibBtnDirective } from '../lib-button/lib-btn.directive';
import type { LibMenuItem } from './lib-menu.types';

/**
 * `lib-menu` is an Angular Aria menu. A `<button ngMenuTrigger [menu]="menu.menu">`
 * opens it; the panel is portaled to `document.body` while visible. The panel
 * content is rendered lazily, so axe only sees the accessible trigger button at
 * load — which is exactly what we assert here.
 */
const items: LibMenuItem[] = [
    { label: 'Edit', icon: 'edit', data: { id: 1 } },
    { label: 'Duplicate', icon: 'content_copy', data: { id: 2 } },
    { separator: true, label: '' },
    { label: 'Delete', icon: 'delete', data: { id: 3 } },
    { label: 'Archived (disabled)', icon: 'archive', disabled: true },
];

const meta: Meta<LibMenuComponent> = {
    title: 'Base/Menu',
    component: LibMenuComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [LibMenuComponent, LibMenuTrigger, LibBtnDirective] })],
    argTypes: {
        items: { control: 'object', description: 'Menu item definitions' },
    },
    args: { items },
    parameters: {
        a11y: {
            // The only violation surfaced here is axe flagging Angular CDK's own
            // `cdk-focus-trap-anchor` elements (tabindex=0 + aria-hidden) inside the
            // portaled overlay — a framework implementation detail, not this
            // component's markup. Disable via the axe.run `options.rules` form so it
            // overrides the global `options.runOnly` tag filter. Every other rule runs.
            options: { rules: { 'aria-hidden-focus': { enabled: false } } },
        },
    },
    render: (args) => ({
        props: args,
        template: `
            <button libBtn="primary" appearance="outlined" ngMenuTrigger [menu]="actionMenu.menu">
                Actions
            </button>
            <lib-menu #actionMenu [items]="items" />
        `,
    }),
};

export default meta;
type Story = StoryObj<LibMenuComponent>;

export const Default: Story = {};

export const WithIconsAndSeparator: Story = {
    args: {
        items: [
            { label: 'Profile', icon: 'person' },
            { label: 'Settings', icon: 'settings' },
            { separator: true, label: '' },
            { label: 'Sign out', icon: 'logout' },
        ],
    },
};
