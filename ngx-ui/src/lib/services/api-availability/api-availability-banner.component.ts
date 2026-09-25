import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ApiAvailabilityService } from './api-availability.service';
import { LibAlertBannerComponent } from '../../components/base/lib-alert-banner/lib-alert-banner.component';
import { LibTranslatePipe } from '../../providers/lib-translate.pipe';

/**
 * App-wide availability notice. It never replaces or disables routed content:
 * cached and offline-capable views remain usable beneath it.
 */
@Component({
    selector: 'lib-api-availability-banner',
    standalone: true,
    imports: [LibAlertBannerComponent, LibTranslatePipe],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @if (visible()) {
        <lib-alert-banner
            class="lib-api-availability-banner"
            [variant]="isOffline() ? 'info' : 'warn'">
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
    protected readonly isOffline = computed(() => this.availability.state() === 'offline');
    protected readonly visible = computed(() => {
        const state = this.availability.state();
        return state === 'offline' || state === 'outage';
    });
    protected readonly titleKey = computed(() =>
        this.isOffline()
            ? 'service_availability.offline_title'
            : 'service_availability.outage_title',
    );
    protected readonly descriptionKey = computed(() =>
        this.isOffline()
            ? 'service_availability.offline_description'
            : 'service_availability.outage_description',
    );
}
