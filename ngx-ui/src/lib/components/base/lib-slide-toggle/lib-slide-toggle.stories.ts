import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibSlideToggleComponent } from './lib-slide-toggle.component';

/**
 * `lib-slide-toggle` is a native `<input type="checkbox" role="switch">` with a
 * themed track/thumb. Projected text content is its accessible name; when used
 * without text, pass `aria-label`. Implements `ControlValueAccessor`; the non-form
 * API is `[checked]` + `(change)`.
 */
const meta: Meta<LibSlideToggleComponent> = {
    title: 'Base/Slide Toggle',
    component: LibSlideToggleComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [LibSlideToggleComponent] })],
    argTypes: {
        checkedInput: { control: 'boolean', name: 'checked', description: 'Checked state (non-form usage)' },
        disabledInput: { control: 'boolean', name: 'disabled', description: 'Disabled state' },
        labelPosition: {
            control: 'inline-radio',
            options: ['before', 'after'],
            description: 'Label side relative to the switch',
        },
    },
    args: { checkedInput: false, disabledInput: false, labelPosition: 'after' },
    render: (args) => ({
        props: args,
        template: `
            <lib-slide-toggle
                [checked]="checkedInput"
                [disabled]="disabledInput"
                [labelPosition]="labelPosition">
                Auto-categorize
            </lib-slide-toggle>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibSlideToggleComponent>;

export const Default: Story = {};
export const Checked: Story = { args: { checkedInput: true } };
export const Disabled: Story = { args: { checkedInput: true, disabledInput: true } };

/** No projected text — labelled via `aria-label` instead. */
export const AriaLabelled: Story = {
    render: (args) => ({
        props: args,
        template: `
            <lib-slide-toggle [checked]="checkedInput" [disabled]="disabledInput" aria-label="Share publicly" />
        `,
    }),
};
