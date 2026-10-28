import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ApiAvailabilityService } from './api-availability.service';
import { ConnectionQualityService } from '../connection-quality/connection-quality.service';
import { LibAlertBannerComponent } from '../../components/base/lib-alert-banner/lib-alert-banner.component';
import { LibTranslatePipe } from '../../providers/lib-translate.pipe';

type BannerKind = 'offline' | 'outage' | 'slow';

/**
 * App-wide availability notice. It never replaces or disables routed content:
 * cached and offline-capable views remain usable beneath it.
 *
 * One notice at a time, most serious first: offline, then a service outage,
 * then a slow connection (ConnectionQualityService: slow API responses or
 * failed lazy chunks). Slow is information, not a warning: nothing is broken
 * yet, things just take longer.
 */
@Component({
    selector: 'lib-api-availability-banner',
    standalone: true,
    imports: [LibAlertBannerComponent, LibTranslatePipe],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @if (kind(); as current) {
        <lib-alert-banner
            class="lib-api-availability-banner"
            [attr.data-kind]="current"
            [variant]="current === 'outage' ? 'warn' : 'info'">
            <strong libAlertTitle>{{ titleKey() | translate }}</strong>
            <span libAlertDescription>{{ descriptionKey() | translate }}</span>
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

        .lib-api-availability-banner {
            width: min(44rem, 100%);
            box-shadow: 0 0.25rem 1rem rgb(0 0 0 / 0.22);
        }
    `,
})
export class LibApiAvailabilityBannerComponent {
    private readonly availability = inject(ApiAvailabilityService);
    private readonly quality = inject(ConnectionQualityService);
    protected readonly kind = computed<BannerKind | null>(() => {
        const state = this.availability.state();
        if (state === 'offline' || state === 'outage') return state;
        return this.quality.slow() ? 'slow' : null;
    });
    protected readonly titleKey = computed(() => `service_availability.${this.kind()}_title`);
    protected readonly descriptionKey = computed(
        () => `service_availability.${this.kind()}_description`,
    );
}
