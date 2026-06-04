import { inject, Injectable, isDevMode, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { UTILS_CONFIG } from '../../utils-config.token';
import posthog from 'posthog-js';

export function posthogProvider() {
    return () => {
        // trigger constructor init
        inject(PosthogService).initPosthog();
    };
}

@Injectable({
    providedIn: 'root',
})
export class PosthogService {
    private config = inject(UTILS_CONFIG);
    private platformId = inject(PLATFORM_ID);

    initPosthog() {
        // PostHog is browser-only - skip on server
        if (!isPlatformBrowser(this.platformId)) {
            return;
        }

        if (!isDevMode()) {
            posthog.init(this.config.POSTHOG_KEY, {
                api_host: this.config.POSTHOG_HOST,
                person_profiles: 'always', // or identified_only
            });
        }
    }
}
