import { ChangeDetectionStrategy, Component, Directive, ViewEncapsulation } from '@angular/core';

/**
 * List container for plain, navigation, and action lists.
 * Items are any element carrying `libListItem` (`<a>`, `<button>`, `<div>`).
 * `--ui-*` themed; layout slots via the marker directives below.
 *
 * @example
 * ```html
 * <lib-list>
 *   <a libListItem [routerLink]="…">
 *     <lib-icon libListItemIcon name="home" />
 *     <span libListItemText><span libListItemTitle>Home</span></span>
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

/** Stacked text column wrapping title + line(s). */
@Directive({ selector: '[libListItemText]', standalone: true, host: { class: 'lib-list-item__text' } })
export class LibListItemTextDirective {}

/** Primary text. */
@Directive({ selector: '[libListItemTitle]', standalone: true, host: { class: 'lib-list-item__title' } })
export class LibListItemTitleDirective {}

/** Secondary text. */
@Directive({ selector: '[libListItemLine]', standalone: true, host: { class: 'lib-list-item__line' } })
export class LibListItemLineDirective {}

/** Trailing content (right-aligned). */
@Directive({ selector: '[libListItemMeta]', standalone: true, host: { class: 'lib-list-item__meta' } })
export class LibListItemMetaDirective {}
