import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibCdkPopoverDirective } from './lib-cdk-popover.directive';
import { LibCdkPopoverContentComponent } from './lib-cdk-popover-content/lib-cdk-popover-content.component';
import { LibBtnDirective } from '../../base/lib-button/lib-btn.directive';

/**
 * EXPERIMENTAL — not part of the stable ngx-ui public API and intentionally not
 * re-exported from `index.ts`.
 *
 * `[libCdkPopover]` is a CDK-overlay-backed popover applied to a trigger element.
 * String content auto-resolves to tooltip semantics (`aria-describedby`); template
 * or component content uses dialog/none semantics. The overlay attaches lazily on
 * hover/click, so axe only sees the accessible trigger button at load.
 */
const meta: Meta<LibCdkPopoverDirective> = {
    title: 'Experimental/CdkPopover',
    decorators: [
        moduleMetadata({
            imports: [
                LibCdkPopoverDirective,
                LibCdkPopoverContentComponent,
                LibBtnDirective,
            ],
        }),
    ],
    tags: ['autodocs'],
    argTypes: {
        content: { control: 'text', description: 'Popover content (string renders a tooltip)' },
        position: {
            control: 'inline-radio',
            options: ['above', 'below', 'before', 'after', 'left', 'right'],
        },
        trigger: { control: 'inline-radio', options: ['hover', 'click', 'manual'] },
        showArrow: { control: 'boolean' },
        showCloseButton: { control: 'boolean' },
        disabled: { control: 'boolean' },
    },
    args: {
        content: 'Themed CDK-overlay popover content.',
        position: 'below',
        trigger: 'hover',
        showArrow: true,
        showCloseButton: false,
        disabled: false,
    },
    render: (args) => ({
        props: args,
        template: `
            <button
                libBtn="primary"
                appearance="outlined"
                [libCdkPopover]="content"
                [position]="position"
                [trigger]="trigger"
                [showArrow]="showArrow"
                [showCloseButton]="showCloseButton"
                [disabled]="disabled">
                Hover or focus me
            </button>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibCdkPopoverDirective>;

export const HoverTooltip: Story = {};

export const ClickPopover: Story = {
    args: { trigger: 'click', showCloseButton: true, position: 'below' },
};

export const Above: Story = { args: { position: 'above' } };
