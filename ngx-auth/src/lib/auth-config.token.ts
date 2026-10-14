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
    /**
     * Runs, in an injection context, after a signed-in session ends because
     * the server refused to refresh it (see {@link AuthService.expireSession}),
     * once the signed-out state has been published.
     *
     * The library never navigates on an auth failure: a visitor reading a
     * public page stays where they are, and guards decide the next
     * navigation. Set this to move a user off a page that is now closed to
     * them, typically to where its guard would send them; pair it with
     * {@link isRouteGuardedBy}. Unset by default.
     */
    onSessionExpired?: () => void;
}

export const AUTH_CONFIG = new InjectionToken<AuthConfig>('AUTH_CONFIG');
