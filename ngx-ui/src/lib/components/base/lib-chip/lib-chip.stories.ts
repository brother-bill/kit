import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibChipComponent } from './lib-chip.component';

/**
 * `lib-chip` is a static, read-only display chip (replaces `mat-chip` for
 * tag/status/badge usage). Colour variants via `color`; `highlighted`/`selected`
 * apply the filled emphasis style.
 */
const meta: Meta<LibChipComponent> = {
    title: 'Base/Chip',
    component: LibChipComponent,
    decorators: [moduleMetadata({ imports: [LibChipComponent] })],
    tags: ['autodocs'],
    argTypes: {
        color: {
            control: 'inline-radio',
            options: ['', 'primary', 'warn', 'accent'],
            description: 'Colour variant (empty = neutral surface chip)',
        },
        highlighted: { control: 'boolean', description: 'Filled emphasis style' },
        selected: { control: 'boolean', description: 'Filled emphasis style' },
    },
    args: { color: 'primary', highlighted: false, selected: false },
    render: (args) => ({
        props: args,
        template: `
            <lib-chip [color]="color" [highlighted]="highlighted" [selected]="selected">
                Active
            </lib-chip>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibChipComponent>;

export const Default: Story = {};
export const Neutral: Story = { args: { color: '' } };
export const WarnHighlighted: Story = { args: { color: 'warn', highlighted: true } };
