import { ChangeDetectionStrategy, Component, ViewEncapsulation, input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';

export type LibCardAppearance = 'outlined' | 'raised' | 'filled';

/**
 * A wrapper component around Material Card with optional frosted glass effect.
 *
 * @example
 * ```html
 * <!-- Basic card -->
 * <lib-card>
 *   <mat-card-content>Content here</mat-card-content>
 * </lib-card>
 *
 * <!-- Frosted glass card -->
 * <lib-card [frosted]="true">
 *   <mat-card-header>
 *     <mat-card-title>Title</mat-card-title>
 *   </mat-card-header>
 *   <mat-card-content>Content with blur effect</mat-card-content>
 * </lib-card>
 * ```
 */
@Component({
    selector: 'lib-card',
    standalone: true,
    imports: [MatCardModule],
    template: `
        <mat-card [appearance]="appearance()" [class.lib-card-frosted]="frosted()">
            <ng-content select="mat-card-header" />
            <ng-content select="mat-card-content" />
            <ng-content select="mat-card-actions" />
            <ng-content select="mat-card-footer" />
            <ng-content />
        </mat-card>
    `,
    styleUrl: './lib-card.component.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LibCardComponent {
    /** Card appearance style */
    appearance = input<LibCardAppearance>('outlined');

    /** Enable frosted glass effect with backdrop blur */
    frosted = input<boolean>(false);
}
