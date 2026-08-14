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
        size: {
            control: 'inline-radio',
            options: ['md', 'sm'],
            description: 'Density — sm for dense surfaces (rows, toolbars)',
        },
    },
    args: { libBtn: 'primary', appearance: 'filled', size: 'md' },
    render: (args) => ({
        props: args,
        template: `<button [libBtn]="libBtn" [appearance]="appearance" [size]="size">Button</button>`,
    }),
};

export default meta;
type Story = StoryObj<LibBtnDirective>;

export const Filled: Story = {};
export const Outlined: Story = { args: { appearance: 'outlined' } };
export const Warn: Story = { args: { libBtn: 'warn', appearance: 'filled' } };

/**
 * Dense variant. Same colour and appearance API — only the control shrinks, so a
 * row of them does not dominate the row they sit in.
 */
export const Small: Story = {
    args: { size: 'sm' },
    render: (args) => ({
        props: args,
        template: `
            <div style="display:flex;gap:8px;align-items:center">
                <button [libBtn]="libBtn" appearance="outlined" [size]="size">Approve</button>
                <button libBtn="neutral" appearance="text" [size]="size">Cancel</button>
                <button libBtn="warn" appearance="outlined" [size]="size">Delete</button>
            </div>
        `,
    }),
};
