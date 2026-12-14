import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/**
 * An app's own entry in `lib-account-menu` (Settings, Admin), declared as
 * content:
 *
 * ```html
 * <lib-account-menu [name]="account.name" [email]="account.email" ...>
 *     <lib-account-menu-item label="Settings" icon="settings" (selected)="openSettings()" />
 * </lib-account-menu>
 * ```
 *
 * It renders nothing itself. The account menu reads it and draws it as a
 * `lib-menu` item, after the "Signed in as" header and before Switch account,
 * in declaration order. A declaration rather than projected markup because
 * Angular Aria's menu only finds items in its own template: projected
 * `ngMenuItem`s would be skipped by the arrow keys.
 */
@Component({
    selector: 'lib-account-menu-item',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: '',
})
export class LibAccountMenuItemComponent {
    /** The item's text (also its accessible name). Already translated. */
    readonly label = input.required<string>();

    /** Optional leading `lib-icon` name. */
    readonly icon = input<string | undefined>(undefined);

    /** Disabled items stay in the menu, announced as unavailable. */
    readonly disabled = input(false);

    /** Emitted when the user chooses the item (pointer, Enter or Space). */
    readonly selected = output<void>();
}
