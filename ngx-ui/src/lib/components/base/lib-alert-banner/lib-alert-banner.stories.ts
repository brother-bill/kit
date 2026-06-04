import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibAlertBannerComponent } from './lib-alert-banner.component';
import { LibBtnDirective } from '../lib-button/lib-btn.directive';

/**
 * `lib-alert-banner` shows a prominent, variant-coloured message. Content is
 * projected into `[libAlertTitle]`, `[libAlertDescription]`, and an optional
 * `[libAlertAction]` button. `dismissible` adds an icon close button with a
 * translated `aria-label`. Error/warn variants render `role="alert"`; the rest
 * are passive `role="status"`.
 */
const meta: Meta<LibAlertBannerComponent> = {
    title: 'Base/Alert Banner',
    component: LibAlertBannerComponent,
    decorators: [moduleMetadata({ imports: [LibAlertBannerComponent, LibBtnDirective] })],
    tags: ['autodocs'],
    argTypes: {
        variant: {
            control: 'inline-radio',
            options: ['success', 'error', 'warn', 'info', 'neutral'],
            description: "Semantic variant controlling the banner's color scheme",
        },
        icon: { control: 'text', description: "Custom icon name (only used when variant is 'neutral')" },
        dismissible: { control: 'boolean', description: 'Whether the banner can be dismissed' },
    },
    args: { variant: 'warn', dismissible: true },
    render: (args) => ({
        props: args,
        template: `
            <lib-alert-banner [variant]="variant" [icon]="icon" [dismissible]="dismissible">
                <span libAlertTitle>Balance mismatch</span>
                <span libAlertDescription>Your transactions don't match your bank balance.</span>
                <button libAlertAction libBtn="primary" appearance="text">Fix now</button>
            </lib-alert-banner>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibAlertBannerComponent>;

export const Warn: Story = {};
export const Success: Story = {
    args: { variant: 'success', dismissible: false },
    render: (args) => ({
        props: args,
        template: `
            <lib-alert-banner [variant]="variant" [dismissible]="dismissible">
                <span libAlertTitle>All caught up</span>
                <span libAlertDescription>Every transaction has been categorised.</span>
            </lib-alert-banner>
        `,
    }),
};
export const Error: Story = { args: { variant: 'error' } };
