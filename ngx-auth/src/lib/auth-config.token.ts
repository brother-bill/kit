import { InjectionToken } from '@angular/core';

export interface AuthConfig {
    apiBaseUrl: string;
    tokenMode?: 'cookie' | 'bearer';
    /**
     * Where {@link UnauthGuard} sends an already-signed-in user who lands on
     * an unauthenticated-only page (e.g. the marketing landing at `/`).
     * Defaults to `/transactions` for backwards compatibility.
     */
    signedInRedirectUrl?: string;
}

export const AUTH_CONFIG = new InjectionToken<AuthConfig>('AUTH_CONFIG');
