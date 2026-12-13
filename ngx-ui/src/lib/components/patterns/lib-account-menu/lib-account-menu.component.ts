import {
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChildren,
    inject,
    input,
    output,
    ViewEncapsulation,
} from '@angular/core';
import { _IdGenerator } from '@angular/cdk/a11y';
import { MenuTrigger } from '@angular/aria/menu';
import { LibMenuComponent } from '../../base/lib-menu/lib-menu.component';
import type { LibMenuClickEvent, LibMenuItem } from '../../base/lib-menu/lib-menu.types';
import { LibIconComponent } from '../../base/lib-icon/lib-icon.component';
import { LibAccountMenuItemComponent } from './lib-account-menu-item.component';
import type { LibAccountSignOutState } from './lib-account-menu.types';

/** What a `lib-menu` item of the account menu stands for. */
type AccountAction =
    | { kind: 'app'; item: LibAccountMenuItemComponent }
    | { kind: 'switch' }
    | { kind: 'sign-out' };

/**
 * The signed-in account, and what can be done about it: Switch account and
 * Sign out (guidelines/platform/account-management.md §2).
 *
 * Presentational only. It knows nothing about sessions: an app passes the
 * account and the sign-out state in, and acts on the two outputs. With
 * ngx-auth that is a few lines:
 *
 * ```html
 * @if (auth.account(); as account) {
 *     <lib-account-menu
 *         [name]="account.name"
 *         [email]="account.email"
 *         [signOutState]="auth.logoutState()"
 *         (switchAccount)="auth.switchAccount()"
 *         (signOut)="auth.logout()">
 *         <lib-account-menu-item label="Settings" icon="settings" (selected)="openSettings()" />
 *     </lib-account-menu>
 * } @else {
 *     <button libBtn (click)="signIn()">Sign in</button>
 * }
 * ```
 *
 * Signed out there is no menu: the app shows its Sign in button instead.
 *
 * - **Trigger:** the account's name, or the generic "Account" when the app
 *   holds no name (pmd-online stores none). Its accessible name is
 *   "Account: <name>", which keeps the visible name inside it (WCAG 2.5.3).
 * - **Open:** a "Signed in as" header (name and email; text, not an item,
 *   and the menu's accessible description, so a screen reader hears the
 *   account before the actions), the app's own `lib-account-menu-item`s,
 *   Switch account, Sign out.
 * - **Signing out:** every item disabled, Sign out reads "Signing out…".
 * - **Sign-out failed:** the header says "You are still signed in on this
 *   browser", Sign out becomes "Try signing out again", and the trigger
 *   carries an error mark described by the same message. Never painted as
 *   signed out: on a shared computer the next person would inherit the
 *   session (ngx-auth README, "Logout").
 * - Both states are announced through a polite live region.
 *
 * Every label is an input with an English default; pass translations.
 * Keyboard and focus are Angular Aria's (through `lib-menu`): Enter, Space
 * or ArrowDown opens, arrows and Home/End move, Enter or Space chooses,
 * Escape closes and returns focus to the trigger.
 */
@Component({
    selector: 'lib-account-menu',
    standalone: true,
    exportAs: 'libAccountMenu',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [LibMenuComponent, MenuTrigger, LibIconComponent],
    templateUrl: './lib-account-menu.component.html',
    styleUrl: './lib-account-menu.component.scss',
    host: {
        class: 'lib-account-menu',
        '[class.lib-account-menu--signing-out]': "signOutState() === 'signing-out'",
        '[class.lib-account-menu--failed]': "signOutState() === 'failed'",
    },
})
export class LibAccountMenuComponent {
    /**
     * The account's display name. Optional: an app that holds no name
     * (pmd-online) leaves it unset, and the trigger reads `accountLabel`.
     */
    readonly name = input<string | null | undefined>(undefined);

    /** The account's email: what tells two Google accounts apart. */
    readonly email = input.required<string>();

    /** Bind ngx-auth's `logoutState()` here. */
    readonly signOutState = input<LibAccountSignOutState>('idle');

    // Labels: English defaults, translated by the app.
    /** The trigger's text without a name, and the prefix of its accessible name. */
    readonly accountLabel = input('Account');
    /** Above the name and email in the open menu. */
    readonly signedInAsLabel = input('Signed in as');
    readonly switchAccountLabel = input('Switch account');
    readonly signOutLabel = input('Sign out');
    /** Sign out's text, and the announcement, while signing out. */
    readonly signingOutLabel = input('Signing out…');
    /** Shown and announced when the sign-out failed. */
    readonly signOutFailedLabel = input('Sign-out failed. You are still signed in on this browser.');
    /** Sign out's text after a failure. */
    readonly retrySignOutLabel = input('Try signing out again');

    /** Switch account was chosen. The app ends this session and starts sign-in with Google's chooser. */
    readonly switchAccount = output<void>();

    /** Sign out (or its retry) was chosen. */
    readonly signOut = output<void>();

    /** The app's own items, in declaration order. */
    private readonly appItems = contentChildren(LibAccountMenuItemComponent);

    private readonly idGenerator = inject(_IdGenerator);
    protected readonly headerId = this.idGenerator.getId('lib-account-menu-header-');
    protected readonly statusId = this.idGenerator.getId('lib-account-menu-status-');

    /** The name, or null when there is none (unset, empty or blank). */
    protected readonly displayName = computed(() => {
        const name = this.name()?.trim();
        if (!name) return null;
        return name;
    });

    /** The trigger's text. */
    protected readonly triggerText = computed(() => this.displayName() ?? this.accountLabel());

    /** "Account: <name>", or just "Account" when there is no name. */
    protected readonly triggerAccessibleName = computed(() => {
        const name = this.displayName();
        return name ? `${this.accountLabel()}: ${name}` : this.accountLabel();
    });

    protected readonly signingOut = computed(() => this.signOutState() === 'signing-out');
    protected readonly failed = computed(() => this.signOutState() === 'failed');

    /** What the live region says: empty while idle, so a change is announced. */
    protected readonly statusMessage = computed(() => {
        switch (this.signOutState()) {
            case 'signing-out':
                return this.signingOutLabel();
            case 'failed':
                return this.signOutFailedLabel();
            default:
                return '';
        }
    });

    protected readonly items = computed<LibMenuItem[]>(() => {
        const busy = this.signingOut();
        const app = this.appItems().map(
            (item): LibMenuItem => ({
                label: item.label(),
                icon: item.icon(),
                disabled: busy || item.disabled(),
                data: { kind: 'app', item } satisfies AccountAction,
            }),
        );
        const signOutText = busy
            ? this.signingOutLabel()
            : this.failed()
              ? this.retrySignOutLabel()
              : this.signOutLabel();
        return [
            ...app,
            ...(app.length ? [{ separator: true, label: '' }] : []),
            {
                label: this.switchAccountLabel(),
                icon: 'switch_account',
                disabled: busy,
                data: { kind: 'switch' } satisfies AccountAction,
            },
            {
                label: signOutText,
                icon: 'logout',
                disabled: busy,
                data: { kind: 'sign-out' } satisfies AccountAction,
            },
        ];
    });

    protected onItemClick(event: LibMenuClickEvent<AccountAction>): void {
        const action = event.data;
        if (!action || event.item.disabled) return;
        switch (action.kind) {
            case 'app':
                action.item.selected.emit();
                return;
            case 'switch':
                this.switchAccount.emit();
                return;
            case 'sign-out':
                this.signOut.emit();
                return;
        }
    }
}
