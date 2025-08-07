import { InjectionToken } from '@angular/core';

export type AuthConfig = {
    apiBaseUrl: string;
};

export const AUTH_CONFIG = new InjectionToken<AuthConfig>('AUTH_CONFIG');
