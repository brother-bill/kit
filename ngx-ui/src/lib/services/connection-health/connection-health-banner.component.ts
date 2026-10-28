import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { ApiAvailabilityService } from '../api-availability/api-availability.service';
import { ConnectionHealthService } from './connection-health.service';
import { LibAlertBannerComponent } from '../../components/base/lib-alert-banner/lib-alert-banner.component';
import { LibExternalLinkDirective } from '../../components/base/lib-external-link/lib-external-link.directive';
import { LibTranslatePipe } from '../../providers/lib-translate.pipe';

/** What the banner is saying, most urgent first. */
export type ConnectionBannerState = 'offline' | 'unreachable' | 'slow' | 'none';

/**
 * Which notice wins. Offline is the device's own state and says something the
 * player can fix, so it outranks the rest. An outage the availability probe
 * confirmed is the same message as an unreachable link: the servers cannot be
 * reached, and both services keep retrying.
 */
export function connectionBannerState(
    availability: ReturnType<ApiAvailabilityService['state']>,
    health: ReturnType<ConnectionHealthService['state']>,
): ConnectionBannerState {
    if (availability === 'offline') return 'offline';
    if (availability === 'outage' || health === 'unreachable') return 'unreachable';
    if (health === 'slow') return 'slow';
    return 'none';
}

/**
 * The app-wide connection notice (2026-10-28): offline, can't reach the
 * servers (red), or the connection is slow (amber), each cleared by the
 * services the moment it stops being true. It replaces
 * `lib-api-availability-banner` for an app that provides
 * `provideConnectionHealth`, and reads that banner's offline keys.
 *
 * It never takes focus and never blocks: routed content stays usable under
 * it, and only its status link takes pointer events. The status link is
 * an ordinary link in the tab order; it opens in a new tab, so following it
 * does not end the session it is reporting on. An app whose controller
 * cannot Tab opens it with `openStatus()` (pmd-online maps a pad button).
 *
 * Keys, from the app's own pack: `connection_health.slow_title`,
 * `slow_description`, `unreachable_title`, `unreachable_description`,
 * `status_link`, and `service_availability.offline_title` /
 * `offline_description`.
 */
@Component({
    selector: 'lib-connection-health-banner',
    standalone: true,
    imports: [LibAlertBannerComponent, LibExternalLinkDirective, LibTranslatePipe],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @if (state() !== 'none') {
        <lib-alert-banner
            class="lib-connection-health-banner"
            [attr.data-state]="state()"
            [variant]="variant()">
            <strong libAlertTitle>{{ titleKey() | translate }}</strong>
            <span libAlertDescription>{{ descriptionKey() | translate }}</span>
            @if (statusUrl && state() !== 'offline') {
            <a
                libAlertAction
                class="lib-connection-health-status"
                [href]="statusUrl"
                [libExternalLink]="true">
                @if (statusHint()) {
                <span class="lib-connection-health-hint" aria-hidden="true">{{ statusHint() }}</span>
                }
                {{ 'connection_health.status_link' | translate }}
            </a>
            }
        </lib-alert-banner>
        }
    `,
    styles: `
        :host {
            position: fixed;
            z-index: 2147483000;
            inset-block-start: max(0.5rem, env(safe-area-inset-top));
            inset-inline: 0.5rem;
            display: flex;
            justify-content: center;
            pointer-events: none;
        }

        .lib-connection-health-banner {
            width: min(44rem, 100%);
            box-shadow: 0 0.25rem 1rem rgb(0 0 0 / 0.22);
        }

        /* Clicks go through the banner to whatever is under it (it can land
           over an app's top bar for as long as the link is slow); only the
           link itself takes them. */
        .lib-connection-health-status {
            pointer-events: auto;
            display: inline-flex;
            align-items: center;
            gap: 0.375rem;
            /* A tap target, not only a click one (WCAG 2.5.8). */
            min-block-size: 1.5rem;
            text-decoration: underline;
            white-space: nowrap;
        }

        .lib-connection-health-hint {
            font-weight: 700;
        }
    `,
})
export class LibConnectionHealthBannerComponent {
    private readonly availability = inject(ApiAvailabilityService);
    private readonly health = inject(ConnectionHealthService);

    /**
     * A short label drawn before the link text, decorative (`aria-hidden`):
     * the controller button that opens it, shown while a pad is in use.
     */
    readonly statusHint = input<string | null>(null);

    protected readonly statusUrl = this.health.statusUrl;
    readonly state = computed(() => connectionBannerState(this.availability.state(), this.health.state()));

    protected readonly variant = computed(() => {
        switch (this.state()) {
            case 'unreachable':
                return 'error';
            case 'slow':
                return 'warn';
            default:
                return 'info';
        }
    });

    protected readonly titleKey = computed(() =>
        this.state() === 'offline'
            ? 'service_availability.offline_title'
            : `connection_health.${this.state()}_title`,
    );

    protected readonly descriptionKey = computed(() =>
        this.state() === 'offline'
            ? 'service_availability.offline_description'
            : `connection_health.${this.state()}_description`,
    );

    /** Open the status explanation in a new tab, as the link does. */
    openStatus(): void {
        if (!this.statusUrl || this.state() === 'none' || this.state() === 'offline') return;
        window.open(this.statusUrl, '_blank', 'noopener');
    }
}
