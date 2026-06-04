import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibToolTipDirective } from './lib-tooltip.directive';
import { LibBtnDirective } from '../lib-button/lib-btn.directive';

/**
 * `libTooltip` renders a CDK-overlay tooltip. This story exists partly to prove
 * the catalog renders overlay-driven components in a real browser (the
 * test-runner exercises the overlay positioning that jsdom cannot).
 */
const meta: Meta<LibToolTipDirective> = {
    title: 'Base/Tooltip',
    decorators: [moduleMetadata({ imports: [LibToolTipDirective, LibBtnDirective] })],
    tags: ['autodocs'],
    argTypes: {
        libTooltip: { control: 'text', description: 'Tooltip message' },
        libTooltipPosition: {
            control: 'inline-radio',
            options: ['above', 'below', 'left', 'right', 'before', 'after'],
        },
        libTooltipDisabled: { control: 'boolean' },
    },
    args: { libTooltip: 'Helpful hint', libTooltipPosition: 'below', libTooltipDisabled: false },
    render: (args) => ({
        props: args,
        template: `
            <button
                libBtn="primary"
                appearance="outlined"
                [libTooltip]="libTooltip"
                [libTooltipPosition]="libTooltipPosition"
                [libTooltipDisabled]="libTooltipDisabled"
            >
                Hover or focus me
            </button>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibToolTipDirective>;

export const Below: Story = {};
export const Above: Story = { args: { libTooltipPosition: 'above' } };
