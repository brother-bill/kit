import type { Meta, StoryObj } from '@storybook/angular';
import { componentWrapperDecorator, moduleMetadata } from '@storybook/angular';
import { LibAccountMenuComponent } from './lib-account-menu.component';
import { LibAccountMenuItemComponent } from './lib-account-menu-item.component';

/**
 * `lib-account-menu`: who is signed in, Switch account and Sign out
 * (guidelines/platform/account-management.md §2). Presentational: the app
 * binds ngx-auth's account and `logoutState()` and handles the two outputs.
 *
 * Shown in a header strip, where apps put it. The panel lives in the CDK
 * overlay, outside the story root, so the screenshots hold the trigger in
 * each state; `Open` opens it from the keyboard and checks focus and names,
 * and axe then checks the open panel too.
 */
type Args = LibAccountMenuComponent & { withAppItems: boolean };

const meta: Meta<Args> = {
    title: 'Patterns/Account Menu',
    component: LibAccountMenuComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [LibAccountMenuComponent, LibAccountMenuItemComponent] })],
    argTypes: {
        name: { control: 'text', description: 'Display name; leave empty when the app holds none' },
        email: { control: 'text' },
        signOutState: { control: 'inline-radio', options: ['idle', 'signing-out', 'failed'] },
        withAppItems: { control: 'boolean', description: "The app's own items (Settings, Admin)" },
    },
    args: {
        name: 'Ada Lovelace',
        email: 'ada.lovelace@example.com',
        signOutState: 'idle',
        withAppItems: false,
    },
    parameters: {
        a11y: {
            // As Base/Menu: Angular CDK's `cdk-focus-trap-anchor` elements
            // (tabindex=0 + aria-hidden) in the open panel's overlay are the
            // framework's, not this component's markup. Every other rule runs.
            options: { rules: { 'aria-hidden-focus': { enabled: false } } },
        },
    },
    render: args => ({
        props: args,
        template: `
            <div style="display: flex; justify-content: flex-end; align-items: center; gap: 1rem; padding: 0.5rem 1rem; background: var(--ui-surface-container); color: var(--ui-on-surface);">
                <span style="margin-inline-end: auto; font-weight: 600;">App header</span>
                <lib-account-menu
                    [name]="name"
                    [email]="email"
                    [signOutState]="signOutState">
                    @if (withAppItems) {
                        <lib-account-menu-item label="Settings" icon="settings" />
                        <lib-account-menu-item label="Admin" icon="shield" />
                    }
                </lib-account-menu>
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<Args>;

/** client-time and the admin console: the name on the trigger. */
export const Default: Story = {};

/** pmd-online stores no name: the trigger reads "Account", the header shows the email only. */
export const EmailOnly: Story = { args: { name: null } };

/** A long name truncates on the trigger; the full name is in its accessible name and the header. */
export const LongName: Story = {
    args: { name: 'Augusta Ada King, Countess of Lovelace', email: 'augusta.ada.king@example.com' },
};

/** The server has not answered the sign-out yet: every item is disabled. */
export const SigningOut: Story = { args: { signOutState: 'signing-out' } };

/** The sign-out failed: still signed in, the trigger carries an error mark, and the menu offers another try. */
export const SignOutFailed: Story = { args: { signOutState: 'failed' } };

/**
 * Room below the header for the open panel: screenshots crop to the story
 * root, and the panel (in the overlay) is only captured where it covers it.
 */
const withRoomForThePanel = componentWrapperDecorator(story => `<div style="min-height: 22rem;">${story}</div>`);

/** Open the menu from the keyboard and wait for focus to land in it. */
async function openFromKeyboard(canvasElement: HTMLElement): Promise<HTMLElement> {
    const { expect, userEvent, waitFor } = await import('storybook/test');
    const trigger = canvasElement.querySelector<HTMLButtonElement>('.lib-account-menu__trigger')!;
    trigger.focus();
    await userEvent.keyboard('{Enter}');
    const panel = await waitFor(() => {
        const el = document.querySelector<HTMLElement>('.lib-menu-panel.lib-menu-portaled');
        if (!el) throw new Error('menu not open');
        return el;
    });
    await waitFor(() => expect(panel.contains(document.activeElement)).toBe(true));
    return panel;
}

/**
 * Opened from the keyboard, with the app's items: focus lands on the first
 * item, and the panel is a menu named "Account" described by its header.
 */
export const Open: Story = {
    args: { withAppItems: true },
    decorators: [withRoomForThePanel],
    play: async ({ canvasElement }) => {
        const { expect } = await import('storybook/test');
        const trigger = canvasElement.querySelector<HTMLButtonElement>('.lib-account-menu__trigger')!;
        await expect(trigger.getAttribute('aria-label')).toBe('Account: Ada Lovelace');

        const panel = await openFromKeyboard(canvasElement);
        await expect(document.activeElement?.textContent.trim()).toBe('Settings');
        await expect(panel.getAttribute('role')).toBe('menu');
        await expect(panel.getAttribute('aria-label')).toBe('Account');
        const header = document.getElementById(panel.getAttribute('aria-describedby')!)!;
        await expect(header.textContent).toContain('ada.lovelace@example.com');
        const names = Array.from(panel.querySelectorAll('[role="menuitem"]')).map(i => i.textContent.trim());
        await expect(names).toEqual(['Settings', 'Admin', 'Switch account', 'Sign out']);
    },
};

/** Opened after a failed sign-out: the header says the session is still live, and Sign out offers another try. */
export const OpenAfterFailedSignOut: Story = {
    args: { name: null, signOutState: 'failed' },
    decorators: [withRoomForThePanel],
    play: async ({ canvasElement }) => {
        const { expect } = await import('storybook/test');
        const panel = await openFromKeyboard(canvasElement);
        const header = document.getElementById(panel.getAttribute('aria-describedby')!)!;
        await expect(header.textContent).toContain('You are still signed in on this browser.');
        const names = Array.from(panel.querySelectorAll('[role="menuitem"]')).map(i => i.textContent.trim());
        await expect(names).toEqual(['Switch account', 'Try signing out again']);
    },
};
