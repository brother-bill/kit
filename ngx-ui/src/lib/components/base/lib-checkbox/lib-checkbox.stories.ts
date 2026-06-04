import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibCheckboxComponent } from './lib-checkbox.component';

/**
 * `lib-checkbox` wraps a native `<input type="checkbox">` in a `<label>`, so the
 * projected text content is its accessible name. Implements `ControlValueAccessor`;
 * the non-form API is `[checked]` + `(change)`.
 */
const meta: Meta<LibCheckboxComponent> = {
    title: 'Base/Checkbox',
    component: LibCheckboxComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [LibCheckboxComponent] })],
    argTypes: {
        checkedInput: { control: 'boolean', name: 'checked', description: 'Checked state (non-form usage)' },
        indeterminate: { control: 'boolean', description: 'Tri-state display' },
        disabledInput: { control: 'boolean', name: 'disabled', description: 'Disabled state' },
        labelPosition: {
            control: 'inline-radio',
            options: ['before', 'after'],
            description: 'Label side relative to the box',
        },
    },
    args: { checkedInput: false, indeterminate: false, disabledInput: false, labelPosition: 'after' },
    render: (args) => ({
        props: args,
        template: `
            <lib-checkbox
                [checked]="checkedInput"
                [indeterminate]="indeterminate"
                [disabled]="disabledInput"
                [labelPosition]="labelPosition">
                Show pending transactions
            </lib-checkbox>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibCheckboxComponent>;

export const Default: Story = {};
export const Checked: Story = { args: { checkedInput: true } };
export const Indeterminate: Story = { args: { indeterminate: true } };
export const Disabled: Story = { args: { checkedInput: true, disabledInput: true } };
