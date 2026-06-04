import { ChangeDetectionStrategy, Component, ViewEncapsulation, input } from '@angular/core';

export type LibCardAppearance = 'outlined' | 'raised' | 'filled';

/**
 * A framework-neutral presentational card, built on `--ui-*` tokens with no
 * Angular Material dependency. Compose with the slot components below
 * (`lib-card-header`, `lib-card-title`, `lib-card-subtitle`, `lib-card-content`,
 * `lib-card-actions`, `lib-card-footer`) — they mirror the old `mat-card-*`
 * slots so consumer markup stays familiar.
 *
 * @example
 * ```html
 * <!-- Basic card -->
 * <lib-card>
 *   <lib-card-content>Content here</lib-card-content>
 * </lib-card>
 *
 * <!-- Frosted glass card with header -->
 * <lib-card [frosted]="true">
 *   <lib-card-header>
 *     <lib-card-title>Title</lib-card-title>
 *   </lib-card-header>
 *   <lib-card-content>Content with blur effect</lib-card-content>
 * </lib-card>
 * ```
 */
@Component({
    selector: 'lib-card',
    standalone: true,
    template: `
        <ng-content select="lib-card-header" />
        <ng-content select="lib-card-content" />
        <ng-content select="lib-card-actions" />
        <ng-content select="lib-card-footer" />
        <ng-content />
    `,
    styleUrl: './lib-card.component.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        class: 'lib-card',
        '[class.lib-card--outlined]': "appearance() === 'outlined'",
        '[class.lib-card--raised]': "appearance() === 'raised'",
        '[class.lib-card--filled]': "appearance() === 'filled'",
        '[class.lib-card-frosted]': 'frosted()',
    },
})
export class LibCardComponent {
    /** Card appearance style */
    appearance = input<LibCardAppearance>('outlined');

    /** Enable frosted glass effect with backdrop blur */
    frosted = input<boolean>(false);
}

/** Header row of a {@link LibCardComponent}; lays out an optional icon/avatar with the title group. */
@Component({
    selector: 'lib-card-header',
    standalone: true,
    template: `<ng-content />`,
    styleUrl: './lib-card.component.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { class: 'lib-card-header' },
})
export class LibCardHeaderComponent {}

/** Primary title text inside a {@link LibCardHeaderComponent}. */
@Component({
    selector: 'lib-card-title',
    standalone: true,
    template: `<ng-content />`,
    styleUrl: './lib-card.component.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { class: 'lib-card-title' },
})
export class LibCardTitleComponent {}

/** Secondary subtitle text inside a {@link LibCardHeaderComponent}. */
@Component({
    selector: 'lib-card-subtitle',
    standalone: true,
    template: `<ng-content />`,
    styleUrl: './lib-card.component.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { class: 'lib-card-subtitle' },
})
export class LibCardSubtitleComponent {}

/** Main body content region of a {@link LibCardComponent}. */
@Component({
    selector: 'lib-card-content',
    standalone: true,
    template: `<ng-content />`,
    styleUrl: './lib-card.component.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { class: 'lib-card-content' },
})
export class LibCardContentComponent {}

/** Action bar (buttons) of a {@link LibCardComponent}. */
@Component({
    selector: 'lib-card-actions',
    standalone: true,
    template: `<ng-content />`,
    styleUrl: './lib-card.component.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { class: 'lib-card-actions' },
})
export class LibCardActionsComponent {}

/** Footer region of a {@link LibCardComponent}. */
@Component({
    selector: 'lib-card-footer',
    standalone: true,
    template: `<ng-content />`,
    styleUrl: './lib-card.component.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { class: 'lib-card-footer' },
})
export class LibCardFooterComponent {}
