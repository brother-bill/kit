import {
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
    output,
    ViewEncapsulation,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { TranslateModule } from '@ngx-translate/core';

export type AlertBannerVariant = 'success' | 'error' | 'warn' | 'info' | 'neutral';

/**
 * Alert banner component for displaying prominent messages to users.
 * Supports dismissible banners with optional action buttons.
 *
 * @example
 * ```html
 * <lib-alert-banner variant="warn" [dismissible]="true" (dismissed)="onDismiss()">
 *   <span libAlertTitle>Balance Mismatch</span>
 *   <span libAlertDescription>Your transactions don't match your bank balance.</span>
 *   <button libAlertAction (click)="fixIt()">Fix Now</button>
 * </lib-alert-banner>
 * ```
 */
@Component({
    selector: 'lib-alert-banner',
    standalone: true,
    imports: [MatIconModule, MatButtonModule, TranslateModule],
    exportAs: 'libAlertBanner',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div
            class="lib-alert-banner"
            [attr.data-variant]="variant()"
            [attr.role]="bannerRole()"
            [attr.aria-live]="bannerAriaLive()">
            <div class="lib-alert-banner-icon" aria-hidden="true">
                <mat-icon>{{ iconName() }}</mat-icon>
            </div>

            <div class="lib-alert-banner-content">
                <ng-content select="[libAlertTitle]" />
                <ng-content select="[libAlertDescription]" />
            </div>

            <div class="lib-alert-banner-actions">
                <ng-content select="[libAlertAction]" />

                @if (dismissible()) {
                <button
                    mat-icon-button
                    class="lib-alert-banner-dismiss"
                    (click)="onDismiss()"
                    [attr.aria-label]="'a11y.dismiss_alert' | translate">
                    <mat-icon>close</mat-icon>
                </button>
                }
            </div>
        </div>
    `,
    styles: [
        `
            .lib-alert-banner {
                display: flex;
                align-items: flex-start;
                gap: 0.75rem;
                padding: 0.75rem 1rem;
                border-radius: 0.5rem;
                border: 1px solid transparent;
            }

            .lib-alert-banner-icon {
                flex-shrink: 0;
                display: flex;
                align-items: center;
                justify-content: center;
            }

            .lib-alert-banner-icon mat-icon {
                font-size: 1.25rem;
                width: 1.25rem;
                height: 1.25rem;
            }

            .lib-alert-banner-content {
                flex: 1;
                min-width: 0;
                display: flex;
                flex-direction: column;
                gap: 0.25rem;
            }

            [libAlertTitle] {
                font-weight: 500;
                font-size: 0.875rem;
                line-height: 1.25rem;
            }

            [libAlertDescription] {
                font-size: 0.8125rem;
                line-height: 1.25rem;
                opacity: 0.9;
            }

            .lib-alert-banner-actions {
                display: flex;
                align-items: center;
                gap: 0.5rem;
                flex-shrink: 0;
            }

            [libAlertAction] {
                font-size: 0.8125rem;
                font-weight: 500;
                padding: 0.25rem 0.75rem;
                border-radius: 0.375rem;
                cursor: pointer;
                border: none;
                background: transparent;
                transition: background-color 0.15s ease;
            }

            .lib-alert-banner-dismiss {
                opacity: 0.7;
            }

            .lib-alert-banner-dismiss:hover {
                opacity: 1;
            }

            /* Success variant */
            .lib-alert-banner[data-variant='success'] {
                background-color: var(--mat-sys-success-container);
                color: var(--mat-sys-on-success-container);
                border-color: var(--mat-sys-success);
            }
            .lib-alert-banner[data-variant='success'] .lib-alert-banner-icon {
                color: var(--mat-sys-success);
            }
            .lib-alert-banner[data-variant='success'] [libAlertAction] {
                color: var(--mat-sys-success);
            }
            .lib-alert-banner[data-variant='success'] [libAlertAction]:hover {
                background-color: color-mix(in srgb, var(--mat-sys-success) 15%, transparent);
            }

            /* Error variant */
            .lib-alert-banner[data-variant='error'] {
                background-color: var(--mat-sys-error-container);
                color: var(--mat-sys-on-error-container);
                border-color: var(--mat-sys-error);
            }
            .lib-alert-banner[data-variant='error'] .lib-alert-banner-icon {
                color: var(--mat-sys-error);
            }
            .lib-alert-banner[data-variant='error'] [libAlertAction] {
                color: var(--mat-sys-error);
            }
            .lib-alert-banner[data-variant='error'] [libAlertAction]:hover {
                background-color: color-mix(in srgb, var(--mat-sys-error) 15%, transparent);
            }

            /* Warn variant */
            .lib-alert-banner[data-variant='warn'] {
                background-color: var(--mat-sys-warn-container);
                color: var(--mat-sys-on-warn-container);
                border-color: var(--mat-sys-warn);
            }
            .lib-alert-banner[data-variant='warn'] .lib-alert-banner-icon {
                color: var(--mat-sys-warn);
            }
            .lib-alert-banner[data-variant='warn'] [libAlertAction] {
                color: var(--mat-sys-on-warn-container);
            }
            .lib-alert-banner[data-variant='warn'] [libAlertAction]:hover {
                background-color: color-mix(in srgb, var(--mat-sys-warn) 15%, transparent);
            }

            /* Info variant */
            .lib-alert-banner[data-variant='info'] {
                background-color: var(--mat-sys-info-container);
                color: var(--mat-sys-on-info-container);
                border-color: var(--mat-sys-info);
            }
            .lib-alert-banner[data-variant='info'] .lib-alert-banner-icon {
                color: var(--mat-sys-info);
            }
            .lib-alert-banner[data-variant='info'] [libAlertAction] {
                color: var(--mat-sys-info);
            }
            .lib-alert-banner[data-variant='info'] [libAlertAction]:hover {
                background-color: color-mix(in srgb, var(--mat-sys-info) 15%, transparent);
            }

            /* Neutral variant */
            .lib-alert-banner[data-variant='neutral'] {
                background-color: var(--mat-sys-surface-container-high);
                color: var(--mat-sys-on-surface);
                border-color: var(--mat-sys-outline-variant);
            }
            .lib-alert-banner[data-variant='neutral'] .lib-alert-banner-icon {
                color: var(--mat-sys-on-surface-variant);
            }
            .lib-alert-banner[data-variant='neutral'] [libAlertAction] {
                color: var(--mat-sys-primary);
            }
            .lib-alert-banner[data-variant='neutral'] [libAlertAction]:hover {
                background-color: color-mix(in srgb, var(--mat-sys-primary) 15%, transparent);
            }
        `,
    ],
})
export class LibAlertBannerComponent {
    /** Semantic variant controlling the banner's color scheme */
    variant = input<AlertBannerVariant>('info');

    /** Custom icon name (only used when variant is 'neutral') */
    icon = input<string>();

    /** Whether the banner can be dismissed by the user */
    dismissible = input<boolean>(false);

    /** Emitted when the user dismisses the banner */
    dismissed = output<void>();

    /**
     * Maps semantic variant to the appropriate ARIA role.
     * Only error/warn variants are alert-worthy; others are passive status messages.
     */
    protected readonly bannerRole = computed(() => {
        const v = this.variant();
        return v === 'error' || v === 'warn' ? 'alert' : 'status';
    });

    protected readonly bannerAriaLive = computed(() => {
        return this.variant() === 'error' ? 'assertive' : 'polite';
    });

    /** Material icon name for the current variant; falls back to the `icon` input then `'info'`. */
    protected readonly iconName = computed(() => {
        switch (this.variant()) {
            case 'success':
                return 'check_circle';
            case 'error':
                return 'error';
            case 'warn':
                return 'warning';
            case 'info':
                return 'info';
            default:
                return this.icon() ?? 'info';
        }
    });

    onDismiss(): void {
        this.dismissed.emit();
    }
}
