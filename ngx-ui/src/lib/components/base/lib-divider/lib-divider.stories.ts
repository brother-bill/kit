import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibDividerComponent } from './lib-divider.component';

/**
 * `lib-divider` is a framework-neutral separator line (replaces `mat-divider`),
 * rendered with `role="separator"`. Defaults to a horizontal rule; set
 * `vertical` for a vertical separator.
 */
const meta: Meta<LibDividerComponent> = {
    title: 'Base/Divider',
    component: LibDividerComponent,
    decorators: [moduleMetadata({ imports: [LibDividerComponent] })],
    tags: ['autodocs'],
    argTypes: {
        vertical: { control: 'boolean', description: 'Render a vertical separator' },
    },
    args: { vertical: false },
    render: (args) => ({
        props: args,
        template: `
            <div style="max-width: 320px;">
                <p style="margin: 0 0 0.75rem;">Above the divider</p>
                <lib-divider [vertical]="vertical" />
                <p style="margin: 0.75rem 0 0;">Below the divider</p>
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibDividerComponent>;

export const Horizontal: Story = {};
export const Vertical: Story = {
    args: { vertical: true },
    render: (args) => ({
        props: args,
        template: `
            <div style="display: flex; align-items: center; gap: 0.75rem; height: 48px;">
                <span>Left</span>
                <lib-divider [vertical]="vertical" />
                <span>Right</span>
            </div>
        `,
    }),
};
