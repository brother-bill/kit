import type { Meta, StoryObj } from '@storybook/angular';
import { LibInlineMessageComponent } from './lib-inline-message.component';

/**
 * `lib-inline-message` is a one-line outcome inside a form, dialog or panel.
 * The tone sets the role (`error` is `role="alert"`, `success`/`info` are
 * `role="status"`), the decorative icon and the AA tint. Render it with `@if`
 * when the message exists. `[announce]="false"` is the non-live variant for a
 * static note; `dismissible` adds a close button outside the live region. For
 * page-level messages with a title or actions, use `lib-alert-banner`.
 */
const meta: Meta<LibInlineMessageComponent> = {
    title: 'Base/Inline Message',
    component: LibInlineMessageComponent,
    tags: ['autodocs'],
    parameters: {
        // No baseline yet: baselines are cut in the VRT container
        // (scripts/vrt-in-container.sh), which this change was not made in.
        vrt: { disable: true },
    },
    argTypes: {
        tone: { control: 'inline-radio', options: ['error', 'success', 'info'] },
        icon: { control: 'text', description: "Replace the tone's icon" },
        announce: { control: 'boolean', description: 'Expose as a live region (default true)' },
        dismissible: { control: 'boolean', description: 'Show a dismiss button outside the live region' },
    },
    args: { tone: 'error' },
    render: (args) => ({
        props: args,
        template: `<lib-inline-message [tone]="tone" [icon]="icon" [announce]="announce ?? true" [dismissible]="dismissible ?? false">Could not save the account. Try again in a moment.</lib-inline-message>`,
    }),
};

export default meta;
type Story = StoryObj<LibInlineMessageComponent>;

export const Error: Story = {};

/** Every tone, as they appear stacked in a dialog. */
export const AllTones: Story = {
    render: () => ({
        template: `
            <div style="display: grid; gap: 0.75rem; max-width: 28rem;">
                <lib-inline-message tone="error">Could not save the account.</lib-inline-message>
                <lib-inline-message tone="success">Balance adjusted.</lib-inline-message>
                <lib-inline-message tone="info">Changes apply from next month.</lib-inline-message>
            </div>
        `,
    }),
};

/** A dismissible error: the close button sits in the box but outside `role="alert"`. */
export const Dismissible: Story = {
    args: { dismissible: true },
};

/**
 * Static notes: `[announce]="false"` drops the role, so notes that are part of
 * the page are read in order, not announced as each one loads.
 */
export const StaticNotes: Story = {
    render: () => ({
        template: `
            <div style="display: grid; gap: 0.75rem; max-width: 28rem;">
                <lib-inline-message tone="info" [announce]="false">pg_stat_statements is not installed on this database.</lib-inline-message>
                <lib-inline-message tone="error" [announce]="false">The backup status could not be read.</lib-inline-message>
            </div>
        `,
    }),
};
