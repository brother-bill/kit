import { InjectionToken } from '@angular/core';

export interface AuthConfig {
    /**
     * Where the API lives: an absolute URL (`https://api.example.com/api`) or a
     * path on this origin (`/api`). {@link authInterceptor} acts only on
     * requests under it; a request anywhere else goes out untouched, with no
     * credentials and no refresh on 401.
     */
    apiBaseUrl: string;
    /**
     * @deprecated Ignored. Sessions are httpOnly cookies, the only mode there
     * is; the token is never readable by script. Kept, narrowed to `'cookie'`,
     * only so a config that still names it compiles. Remove it from your
     * config.
     */
    tokenMode?: 'cookie';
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
    /**
     * Runs, in an injection context, after a logout the server accepted
     * (see {@link AuthService.logout}), once the signed-out state has been
     * published. It replaces the default navigation to `/`: navigate from it
     * to send the user elsewhere, or leave it empty to stay on the page.
     */
    onLogout?: () => void;
}

export const AUTH_CONFIG = new InjectionToken<AuthConfig>('AUTH_CONFIG');
