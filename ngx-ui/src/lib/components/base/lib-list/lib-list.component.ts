import { ChangeDetectionStrategy, Component, Directive, ViewEncapsulation } from '@angular/core';

/**
 * List container for plain, navigation, and action lists.
 * Items are any element carrying `libListItem` (`<a>`, `<button>`, `<div>`).
 * `--ui-*` themed; a leading icon slot via `libListItemIcon`.
 *
 * Internal to ngx-ui (not exported from the package): `lib-sidenav-nav`
 * renders its rows with it. Apps style those rows through the `lib-list-item`
 * class and its `--lib-list-item-*` custom properties.
 *
 * Emits `role="list"` / `role="listitem"` so the grouping is programmatically
 * determinable — **WCAG 2.2 SC 1.3.1 Info and Relationships (Level A)**:
 * structure conveyed visually (a list of related items) must be exposed to
 * assistive tech. A bare stack of `<a>`/`<div>` would look like a list but not
 * announce as one.
 *
 * Choosing the right pattern:
 * - **Static set with a fixed, small number of choices** (e.g. a footer's
 *   action buttons, a settings menu): `lib-list` is correct. Each item is in
 *   the normal Tab order; do NOT add an arrow-key controller. Satisfies 1.3.1.
 * - **Arbitrary / dynamic data the user selects among** (accounts, search
 *   results, categories): use the **listbox/option** roving-focus pattern with
 *   arrow-key navigation instead — see {@link LibSelectComponent}, which
 *   implements `aria-activedescendant`. That satisfies **SC 2.1.1 Keyboard
 *   (Level A)** for a single-tab-stop composite widget. `lib-list` is a list,
 *   not a composite widget, so it deliberately does not hijack arrow keys.
 *
 * @example
 * ```html
 * <lib-list>
 *   <a libListItem [routerLink]="…">
 *     <lib-icon libListItemIcon name="home" />
 *     Home
 *   </a>
 * </lib-list>
 * ```
 */
@Component({
    selector: 'lib-list',
    standalone: true,
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `<ng-content />`,
    styleUrl: './lib-list.component.scss',
    host: { class: 'lib-list', role: 'list' },
})
export class LibListComponent {}

/** Row inside a {@link LibListComponent}. */
@Directive({
    selector: '[libListItem]',
    standalone: true,
    host: { class: 'lib-list-item', role: 'listitem' },
})
export class LibListItemDirective {}

/** Leading icon slot. */
@Directive({ selector: '[libListItemIcon]', standalone: true, host: { class: 'lib-list-item__icon' } })
export class LibListItemIconDirective {}
