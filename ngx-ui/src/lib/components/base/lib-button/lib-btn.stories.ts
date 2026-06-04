import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibBtnDirective } from './lib-btn.directive';

/**
 * `libBtn` is an attribute directive applied to a native `<button>`, so it stays
 * accessible by default. `libBtn` selects the color variant; `appearance` selects
 * the visual treatment.
 */
const meta: Meta<LibBtnDirective> = {
    title: 'Base/Button',
    decorators: [moduleMetadata({ imports: [LibBtnDirective] })],
    tags: ['autodocs'],
    argTypes: {
        libBtn: {
            control: 'inline-radio',
            options: ['primary', 'secondary', 'tertiary', 'warn', 'neutral'],
            description: 'Color variant',
        },
        appearance: {
            control: 'select',
            options: ['text', 'filled', 'outlined', 'elevated', 'tonal'],
            description: 'Visual treatment',
        },
    },
    args: { libBtn: 'primary', appearance: 'filled' },
    render: (args) => ({
        props: args,
        template: `<button [libBtn]="libBtn" [appearance]="appearance">Button</button>`,
    }),
};

export default meta;
type Story = StoryObj<LibBtnDirective>;

export const Filled: Story = {};
export const Outlined: Story = { args: { appearance: 'outlined' } };
export const Warn: Story = { args: { libBtn: 'warn', appearance: 'filled' } };
