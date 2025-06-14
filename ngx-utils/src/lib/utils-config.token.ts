import { InjectionToken } from '@angular/core';

export interface UtilsConfig {
    POSTHOG_KEY: string;
    POSTHOG_HOST: string;
}

export const UTILS_CONFIG = new InjectionToken<UtilsConfig>('UTILS_CONFIG');
