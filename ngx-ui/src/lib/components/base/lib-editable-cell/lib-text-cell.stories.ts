import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibTextCellComponent } from './lib-text-cell.component';

/**
 * Inline-editable text cell. The whole cell is a button; clicking (or Enter /
 * Space) turns it into a labelled text input with a CDK-overlay action panel.
 * Rendered inside a sized box so the cell has somewhere to fill.
 */
const meta: Meta<LibTextCellComponent> = {
    title: 'Base/Editable Cell/Text Cell',
    component: LibTextCellComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [LibTextCellComponent] })],
    argTypes: {
        value: { control: 'text' },
        label: { control: 'text' },
        placeholder: { control: 'text' },
        disabled: { control: 'boolean' },
        hasOverrideInput: { control: 'boolean', name: 'hasOverride' },
    },
    args: {
        value: 'Whole Foods Market',
        label: 'Merchant',
        placeholder: 'No merchant',
        disabled: false,
        hasOverrideInput: false,
    },
    render: (args) => ({
        props: args,
        template: `
            <div style="position: relative; width: 240px; height: 44px; border: 1px solid var(--ui-outline, #ccc); border-radius: 4px;">
                <lib-text-cell
                    [value]="value"
                    [label]="label"
                    [placeholder]="placeholder"
                    [disabled]="disabled"
                    [hasOverride]="hasOverrideInput" />
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibTextCellComponent>;

export const Default: Story = {};
export const WithOverride: Story = { args: { hasOverrideInput: true } };
export const Disabled: Story = { args: { disabled: true } };
