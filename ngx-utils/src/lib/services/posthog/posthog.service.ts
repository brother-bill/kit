import { inject, Injectable } from '@angular/core';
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

    initPosthog() {
        console.log('POST HOG INIT');
        posthog.init(this.config.POSTHOG_KEY, {
            api_host: this.config.POSTHOG_HOST,
            person_profiles: 'always', // or identified_only
        });
    }
}
