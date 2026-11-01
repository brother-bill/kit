import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibProgressBarComponent } from './lib-progress-bar.component';

/**
 * `lib-progress-bar` is a linear progress indicator with `role="progressbar"`.
 * `determinate`/`buffer` modes expose `value` and announce `aria-valuenow`;
 * `indeterminate`/`query` animate continuously.
 * Always supply `ariaLabel` so screen readers know what the progress represents.
 */
const meta: Meta<LibProgressBarComponent> = {
    title: 'Base/Progress Bar',
    component: LibProgressBarComponent,
    decorators: [moduleMetadata({ imports: [LibProgressBarComponent] })],
    tags: ['autodocs'],
    argTypes: {
        mode: {
            control: 'inline-radio',
            options: ['determinate', 'indeterminate', 'buffer', 'query'],
            description: 'Mode of the progress bar',
        },
        value: { control: { type: 'number', min: 0, max: 100 }, description: 'Progress value (0–100)' },
        bufferValue: {
            control: { type: 'number', min: 0, max: 100 },
            description: 'Buffer value (0–100)',
        },
        color: {
            control: 'inline-radio',
            options: ['primary', 'accent', 'warn'],
            description: 'Theme color palette',
        },
        orientation: {
            control: 'inline-radio',
            options: ['horizontal', 'vertical'],
            // A control on the default story rather than a story of its own,
            // so it adds no VRT baseline. Vertical takes its container's
            // height; give the canvas one to see it fill.
            description: 'Fill left to right, or bottom to top (vertical takes its container height)',
        },
        ariaLabel: { control: 'text', description: 'Accessible name for the progress bar' },
        ariaValueText: { control: 'text', description: 'Custom textual representation of the value' },
    },
    args: {
        mode: 'determinate',
        value: 60,
        bufferValue: 80,
        color: 'primary',
        orientation: 'horizontal',
        ariaLabel: 'Importing transactions',
        ariaValueText: '',
    },
    render: (args) => ({
        props: args,
        template: `
            <lib-progress-bar
                style="display: block; max-width: 320px;"
                [mode]="mode"
                [value]="value"
                [bufferValue]="bufferValue"
                [color]="color"
                [orientation]="orientation"
                [ariaLabel]="ariaLabel"
                [ariaValueText]="ariaValueText"
            />
        `,
    }),
};

export default meta;
type Story = StoryObj<LibProgressBarComponent>;

export const Determinate: Story = {};
export const Indeterminate: Story = {
    args: { mode: 'indeterminate', ariaLabel: 'Loading' },
};
export const Buffer: Story = { args: { mode: 'buffer', value: 40, bufferValue: 70 } };
