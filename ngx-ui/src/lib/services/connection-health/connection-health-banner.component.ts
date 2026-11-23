import {
    ChangeDetectionStrategy,
    Component,
    booleanAttribute,
    computed,
    inject,
    input,
    linkedSignal,
} from '@angular/core';
import { ApiAvailabilityService, ConnectionHealthService } from '@singularity/ngx-utils';
import { LibAlertBannerComponent } from '../../components/base/lib-alert-banner/lib-alert-banner.component';
import { LibGameNoticeComponent } from '../../components/game/lib-game-notice/lib-game-notice.component';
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
 * Two looks. `alert` (the default) is `lib-alert-banner`, in the `--ui-*`
 * palette of a look class on `<html>`. `game` is `lib-game-notice`, which
 * states its own panel, text color and font, for a game whose page sets
 * none of them: without it a game got the alert banner's transparent box in
 * the browser's default serif (pmd-online, 2026-11-23). In the game look the
 * sizes are `em` off the host's font size, so the app sizes it there.
 *
 * `dismissible` adds a dismiss button. A dismissed notice stays hidden
 * while its state holds, and shows again when the state changes (slow to
 * unreachable, or clear and then slow again): the player has read THIS
 * notice, not every later one.
 *
 * Placement, as custom properties on the host (or an ancestor):
 *
 *   --lib-connection-health-banner-top        (default max(0.5rem, env(safe-area-inset-top)))
 *   --lib-connection-health-banner-bottom     (default auto)
 *   --lib-connection-health-banner-left       (default 0.5rem)
 *   --lib-connection-health-banner-right      (default 0.5rem)
 *   --lib-connection-health-banner-max-width  (default 44rem)
 *   --lib-connection-health-banner-align      (the notice's block alignment
 *                                              when top and bottom are both
 *                                              set; default flex-start)
 *   --lib-connection-health-banner-z          (default 2147483000)
 *
 * Keys, from the app's own pack: `connection_health.slow_title`,
 * `slow_description`, `unreachable_title`, `unreachable_description`,
 * `status_link`, and `service_availability.offline_title` /
 * `offline_description`.
 */
@Component({
    selector: 'lib-connection-health-banner',
    standalone: true,
    imports: [LibAlertBannerComponent, LibGameNoticeComponent, LibExternalLinkDirective, LibTranslatePipe],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @if (visible()) {
        @if (look() === 'game') {
        <lib-game-notice
            class="lib-connection-health-banner"
            [attr.data-state]="state()"
            [tone]="variant()"
            [dismissible]="dismissible()"
            [dismissLabel]="dismissLabel()"
            (dismissed)="dismiss()">
            <strong libGameNoticeTitle>{{ titleKey() | translate }}</strong>
            <span libGameNoticeDescription>{{ descriptionKey() | translate }}</span>
            @if (statusUrl && state() !== 'offline') {
            <a
                libGameNoticeAction
                class="lib-connection-health-status"
                [href]="statusUrl"
                [libExternalLink]="true">
                @if (statusHint()) {
                <span class="lib-connection-health-hint" aria-hidden="true">{{ statusHint() }}</span>
                }
                {{ 'connection_health.status_link' | translate }}
            </a>
            }
        </lib-game-notice>
        } @else {
        <lib-alert-banner
            class="lib-connection-health-banner"
            [attr.data-state]="state()"
            [variant]="variant()"
            [dismissible]="dismissible()"
            (dismissed)="dismiss()">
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
        }
    `,
    styles: `
        :host {
            position: fixed;
            z-index: var(--lib-connection-health-banner-z, 2147483000);
            top: var(--lib-connection-health-banner-top, max(0.5rem, env(safe-area-inset-top)));
            bottom: var(--lib-connection-health-banner-bottom, auto);
            left: var(--lib-connection-health-banner-left, 0.5rem);
            right: var(--lib-connection-health-banner-right, 0.5rem);
            display: flex;
            justify-content: center;
            align-items: var(--lib-connection-health-banner-align, flex-start);
            pointer-events: none;
        }

        .lib-connection-health-banner {
            width: min(var(--lib-connection-health-banner-max-width, 44rem), 100%);
        }

        lib-alert-banner.lib-connection-health-banner {
            box-shadow: 0 0.25rem 1rem rgb(0 0 0 / 0.22);
        }

        /* Clicks go through the banner to whatever is under it (it can land
           over an app's top bar for as long as the link is slow); only the
           link itself takes them. The game look's link is the notice's
           action, which sizes itself (lib-game-notice). */
        lib-alert-banner .lib-connection-health-status {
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

    /** `alert`: ngx-ui's alert banner, in the page's `--ui-*` palette. `game`: `lib-game-notice`, which brings its own. */
    readonly look = input<'alert' | 'game'>('alert');

    /** Show a dismiss button; a dismissed notice comes back when the state changes. */
    readonly dismissible = input(false, { transform: booleanAttribute });

    /** The dismiss button's accessible name (game look): a key the app's translations resolve, or plain text. */
    readonly dismissLabel = input<string>('');

    protected readonly statusUrl = this.health.statusUrl;
    readonly state = computed(() => connectionBannerState(this.availability.state(), this.health.state()));

    /** Dismissed for the state on screen; any change of state resets it. */
    private readonly dismissedState = linkedSignal({ source: this.state, computation: () => false });

    /** Whether a notice is on screen. */
    readonly visible = computed(() => this.state() !== 'none' && !this.dismissedState());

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

    /** Hide the notice until the state changes (the dismiss button calls this). */
    dismiss(): void {
        if (this.state() !== 'none') this.dismissedState.set(true);
    }

    /** Open the status explanation in a new tab, as the link does. */
    openStatus(): void {
        if (!this.statusUrl || this.state() === 'none' || this.state() === 'offline') return;
        window.open(this.statusUrl, '_blank', 'noopener');
    }
}
