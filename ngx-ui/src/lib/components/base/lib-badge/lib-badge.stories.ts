import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibBadgeDirective } from './lib-badge.directive';
import { LibBtnDirective } from '../lib-button/lib-btn.directive';

/**
 * `libBadge` is an attribute directive that renders a positioned count/dot badge
 * inside its host element. The badge text is `aria-hidden`; supply
 * `libBadgeDescription` to expose an accessible label for screen readers.
 */
const meta: Meta<LibBadgeDirective> = {
    title: 'Base/Badge',
    decorators: [moduleMetadata({ imports: [LibBadgeDirective, LibBtnDirective] })],
    tags: ['autodocs'],
    argTypes: {
        content: { control: 'text', description: 'Badge content (number or short string)' },
        color: {
            control: 'inline-radio',
            options: ['primary', 'warn', 'accent'],
            description: 'Colour variant',
        },
        size: {
            control: 'inline-radio',
            options: ['small', 'medium', 'large'],
            description: 'Size variant',
        },
        hidden: { control: 'boolean', description: 'Hide the badge without removing the host' },
        description: {
            control: 'text',
            description: "Accessible description appended to the host's label",
        },
    },
    args: {
        content: 8,
        color: 'primary',
        size: 'medium',
        hidden: false,
        description: '8 unread notifications',
    },
    render: (args) => ({
        props: args,
        template: `
            <button
                libBtn="primary"
                appearance="filled"
                [libBadge]="content"
                [libBadgeColor]="color"
                [libBadgeSize]="size"
                [libBadgeHidden]="hidden"
                [libBadgeDescription]="description"
            >
                Notifications
            </button>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibBadgeDirective>;

export const Default: Story = {};
export const Warn: Story = { args: { content: 3, color: 'warn', description: '3 errors' } };
export const Large: Story = { args: { content: 99, size: 'large', description: '99 items' } };
