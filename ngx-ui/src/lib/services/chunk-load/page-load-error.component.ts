import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LibAlertBannerComponent } from '../../components/base/lib-alert-banner/lib-alert-banner.component';
import { LibTranslatePipe } from '../../providers/lib-translate.pipe';
import { ChunkLoadRecoveryService } from './chunk-load-recovery.service';

/**
 * The visible half of ChunkLoadRecoveryService: place it next to the
 * `<router-outlet>`. Renders nothing until a page fails to load, then an
 * error with a Retry button, so a lost chunk is never a blank page.
 */
@Component({
    selector: 'lib-page-load-error',
    standalone: true,
    imports: [LibAlertBannerComponent, LibTranslatePipe],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @if (recovery.failedUrl() !== null) {
        <lib-alert-banner class="lib-page-load-error" variant="error">
            <strong libAlertTitle>{{ 'service_availability.page_error_title' | translate }}</strong>
            <span libAlertDescription>
                {{ 'service_availability.page_error_description' | translate }}
            </span>
            <button type="button" libAlertAction (click)="recovery.retry()">
                {{ 'service_availability.page_error_retry' | translate }}
            </button>
        </lib-alert-banner>
        }
    `,
    styles: `
        :host {
            display: block;
        }

        /* Idle, the @if renders only a comment node, which :empty ignores: the
         * host takes no room at all. Without this a flex or grid parent that
         * sizes its children (tt-budget's content frame gives every non-outlet
         * child flex: 1) hands the blank banner half the page. */
        :host:empty {
            display: none;
        }

        .lib-page-load-error {
            display: block;
            margin-block: 1rem;
        }
    `,
})
export class LibPageLoadErrorComponent {
    protected readonly recovery = inject(ChunkLoadRecoveryService);
}
