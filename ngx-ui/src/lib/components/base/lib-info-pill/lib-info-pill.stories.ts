import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibInfoPillComponent } from './lib-info-pill.component';

/**
 * `lib-info-pill` is a compact rounded status pill. The semantic `variant` drives
 * the colour scheme; `showDot` adds a small leading colour indicator (the dot is
 * decorative / `aria-hidden`, so the text carries the meaning).
 */
const meta: Meta<LibInfoPillComponent> = {
    title: 'Base/Info Pill',
    component: LibInfoPillComponent,
    decorators: [moduleMetadata({ imports: [LibInfoPillComponent] })],
    tags: ['autodocs'],
    argTypes: {
        variant: {
            control: 'select',
            options: ['success', 'error', 'warn', 'info', 'neutral', 'primary', 'tertiary'],
            description: 'Semantic variant of the pill',
        },
        showDot: { control: 'boolean', description: 'Show a colored dot indicator' },
    },
    args: { variant: 'success', showDot: true },
    render: (args) => ({
        props: args,
        template: `
            <lib-info-pill [variant]="variant" [showDot]="showDot">Synced</lib-info-pill>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibInfoPillComponent>;

export const Success: Story = {};
export const Error: Story = { args: { variant: 'error' } };
export const NeutralNoDot: Story = { args: { variant: 'neutral', showDot: false } };
