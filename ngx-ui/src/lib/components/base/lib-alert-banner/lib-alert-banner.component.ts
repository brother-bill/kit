import {
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
    output,
    ViewEncapsulation,
} from '@angular/core';
import { LibIconComponent } from '../lib-icon/lib-icon.component';
import { LibBtnDirective } from '../lib-button/lib-btn.directive';
import { LibTranslatePipe } from '../../../providers/lib-translate.pipe';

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
    imports: [LibIconComponent, LibBtnDirective, LibTranslatePipe],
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
                <lib-icon [name]="iconName()" />
            </div>

            <div class="lib-alert-banner-content">
                <ng-content select="[libAlertTitle]" />
                <ng-content select="[libAlertDescription]" />
                <!--
                    Catch-all, and load-bearing.

                    Without it, content matching none of the named slots is
                    silently DROPPED and the banner renders as a lone icon with
                    no words beside it. A banner whose only child is an
                    interpolated message reads as obviously correct and shipped
                    an admin console where a server's refusal was invisible:
                    the operator saw an error icon and nothing to read. Losing
                    a message is never the right default, so the named slots
                    are for structure, not for opting in to being rendered.
                -->
                <ng-content />
            </div>

            <div class="lib-alert-banner-actions">
                <ng-content select="[libAlertAction]" />

                @if (dismissible()) {
                <button libBtn="neutral" appearance="icon"
                   
                    class="lib-alert-banner-dismiss"
                    (click)="onDismiss()"
                    [attr.aria-label]="'a11y.dismiss_alert' | translate">
                    <lib-icon name="close" />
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

            .lib-alert-banner-icon lib-icon {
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
                font-size: var(--ui-body-medium-size, 0.875rem);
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
                font-size: var(--ui-label-large-size, 0.875rem);
                font-weight: 500;
                padding: 0.25rem 0.75rem;
                border-radius: 0.375rem;
                cursor: pointer;
                border: none;
                background: transparent;
                transition: background-color var(--ui-motion-state);
            }

            .lib-alert-banner-dismiss {
                opacity: 0.7;
                /* A host that lets clicks through the banner
                   (pointer-events: none, lib-connection-health-banner)
                   still lets this one land. */
                pointer-events: auto;
            }

            .lib-alert-banner-dismiss:hover {
                opacity: 1;
            }

            /* Success variant */
            .lib-alert-banner[data-variant='success'] {
                background-color: var(--ui-success-container);
                color: var(--ui-on-success-container);
                border-color: var(--ui-success);
            }
            .lib-alert-banner[data-variant='success'] .lib-alert-banner-icon {
                color: var(--ui-success);
            }
            .lib-alert-banner[data-variant='success'] [libAlertAction] {
                /* on-container, not the accent color: the accent sits at ~5:1
                   on its container, so any hover tint would drop it below AA
                   (caught by the hover-contrast sweep). */
                color: var(--ui-on-success-container);
            }
            .lib-alert-banner[data-variant='success'] [libAlertAction]:hover {
                background-color: color-mix(in srgb, var(--ui-success) 15%, transparent);
            }

            /* Error variant */
            .lib-alert-banner[data-variant='error'] {
                background-color: var(--ui-error-container);
                color: var(--ui-on-error-container);
                border-color: var(--ui-error);
            }
            .lib-alert-banner[data-variant='error'] .lib-alert-banner-icon {
                color: var(--ui-error);
            }
            .lib-alert-banner[data-variant='error'] [libAlertAction] {
                /* on-container, not the accent color: the accent sits at ~5:1
                   on its container, so any hover tint would drop it below AA
                   (caught by the hover-contrast sweep). */
                color: var(--ui-on-error-container);
            }
            .lib-alert-banner[data-variant='error'] [libAlertAction]:hover {
                background-color: color-mix(in srgb, var(--ui-error) 15%, transparent);
            }

            /* Warn variant */
            .lib-alert-banner[data-variant='warn'] {
                background-color: var(--ui-warn-container);
                color: var(--ui-on-warn-container);
                border-color: var(--ui-warn);
            }
            .lib-alert-banner[data-variant='warn'] .lib-alert-banner-icon {
                color: var(--ui-warn);
            }
            .lib-alert-banner[data-variant='warn'] [libAlertAction] {
                color: var(--ui-on-warn-container);
            }
            .lib-alert-banner[data-variant='warn'] [libAlertAction]:hover {
                background-color: color-mix(in srgb, var(--ui-warn) 15%, transparent);
            }

            /* Info variant */
            .lib-alert-banner[data-variant='info'] {
                background-color: var(--ui-info-container);
                color: var(--ui-on-info-container);
                border-color: var(--ui-info);
            }
            .lib-alert-banner[data-variant='info'] .lib-alert-banner-icon {
                color: var(--ui-info);
            }
            .lib-alert-banner[data-variant='info'] [libAlertAction] {
                /* on-container, not the accent color: the accent sits at ~5:1
                   on its container, so any hover tint would drop it below AA
                   (caught by the hover-contrast sweep). */
                color: var(--ui-on-info-container);
            }
            .lib-alert-banner[data-variant='info'] [libAlertAction]:hover {
                background-color: color-mix(in srgb, var(--ui-info) 15%, transparent);
            }

            /* Neutral variant */
            .lib-alert-banner[data-variant='neutral'] {
                background-color: var(--ui-surface-container-high);
                color: var(--ui-on-surface);
                border-color: var(--ui-outline-variant);
            }
            .lib-alert-banner[data-variant='neutral'] .lib-alert-banner-icon {
                color: var(--ui-on-surface-variant);
            }
            .lib-alert-banner[data-variant='neutral'] [libAlertAction] {
                color: var(--ui-primary);
            }
            .lib-alert-banner[data-variant='neutral'] [libAlertAction]:hover {
                background-color: color-mix(in srgb, var(--ui-primary) 15%, transparent);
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

    /** Icon name for the current variant; falls back to the `icon` input then `'info'`. */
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
