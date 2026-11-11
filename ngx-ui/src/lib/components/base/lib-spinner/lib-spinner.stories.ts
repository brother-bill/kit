import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibSpinnerComponent } from './lib-spinner.component';

/**
 * `lib-spinner` is an indeterminate CSS spinner with `role="progressbar"`.
 * It inherits its color from `currentColor`. It is always named: by
 * `label` when given, otherwise by a translated "Loading" (the
 * `NoLabel` story renders that default, so the axe gate sees it).
 */
const meta: Meta<LibSpinnerComponent> = {
    title: 'Base/Spinner',
    component: LibSpinnerComponent,
    decorators: [moduleMetadata({ imports: [LibSpinnerComponent] })],
    tags: ['autodocs'],
    argTypes: {
        diameter: { control: { type: 'number', min: 12, max: 96 }, description: 'Outer diameter in px' },
        strokeWidth: {
            control: { type: 'number', min: 1, max: 12 },
            description: 'Ring stroke width in px',
        },
        label: {
            control: 'text',
            description: 'Accessible label; empty falls back to a translated "Loading"',
        },
    },
    args: { diameter: 24, strokeWidth: 3, label: 'Loading' },
    render: (args) => ({
        props: args,
        template: `
            <lib-spinner [diameter]="diameter" [strokeWidth]="strokeWidth" [label]="label" />
        `,
    }),
};

export default meta;
type Story = StoryObj<LibSpinnerComponent>;

export const Default: Story = {};
export const Large: Story = { args: { diameter: 64, strokeWidth: 6 } };

/** No inputs at all: the host is named by the built-in "Loading". */
export const NoLabel: Story = {
    render: () => ({ template: `<lib-spinner />` }),
};
