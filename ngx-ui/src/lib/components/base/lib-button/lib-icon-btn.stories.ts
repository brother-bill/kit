import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibBtnDirective } from './lib-btn.directive';
import { LibIconComponent } from '../lib-icon/lib-icon.component';
import { LibToolTipDirective } from '../lib-tooltip/lib-tooltip.directive';

/**
 * Icon buttons are created with `libBtn appearance="icon"` — `LibIconBtnDirective`
 * is applied automatically via `hostDirectives`, never used directly. Because the
 * button has no visible text, it MUST carry an accessible name: either an
 * `aria-label` or a `libTooltip` (the directive promotes the tooltip to the
 * button's label). The visible glyph comes from a nested `lib-icon`.
 */
const meta: Meta<LibBtnDirective> = {
    title: 'Base/Icon Button',
    decorators: [
        moduleMetadata({
            imports: [LibBtnDirective, LibIconComponent, LibToolTipDirective],
        }),
    ],
    tags: ['autodocs'],
    argTypes: {
        libBtn: {
            control: 'inline-radio',
            options: ['primary', 'secondary', 'tertiary', 'warn', 'neutral'],
            description: 'Color variant',
        },
    },
    args: { libBtn: 'neutral' },
    render: (args) => ({
        props: args,
        template: `
            <button [libBtn]="libBtn" appearance="icon" aria-label="Delete item">
                <lib-icon name="delete" />
            </button>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibBtnDirective>;

/** Accessible name supplied via `aria-label`. */
export const WithAriaLabel: Story = {};

/** Accessible name supplied via `libTooltip` (promoted to the button's label). */
export const WithTooltip: Story = {
    args: { libBtn: 'primary' },
    render: (args) => ({
        props: args,
        template: `
            <button [libBtn]="libBtn" appearance="icon" libTooltip="Edit">
                <lib-icon name="edit" />
            </button>
        `,
    }),
};
