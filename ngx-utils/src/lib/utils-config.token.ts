import { InjectionToken } from '@angular/core';

export interface UtilsConfig {
    POSTHOG_KEY: string;
    POSTHOG_HOST: string;
    POSTHOG_MODE?: 'app' | 'marketing';
    POSTHOG_BOOTSTRAP_DISTINCT_ID?: string;
}

export const UTILS_CONFIG = new InjectionToken<UtilsConfig>('UTILS_CONFIG');
