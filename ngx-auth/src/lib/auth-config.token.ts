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
     * them, typically to where its guard would send them:
     * {@link leaveGuardedRoutesOnExpiry} builds that from a guard list
     * (on {@link isRouteGuardedBy}). Unset by default.
     */
    onSessionExpired?: () => void;
    /**
     * Runs, in an injection context, after a logout the server accepted
     * (see {@link AuthService.logout}), once the signed-out state has been
     * published. It replaces the default navigation to `/`: navigate from it
     * to send the user elsewhere, or leave it empty to stay on the page.
     */
    onLogout?: () => void;
    /**
     * For an app whose sign-in is not the browser-redirect flow
     * (pmd-online's Google Identity Services button): runs, in an injection
     * context, after the logout {@link AuthService.switchAccount} started was
     * confirmed by the server, INSTEAD of leaving for Google with its account
     * chooser. Open the app's own sign-in from it (pmd-online: call
     * `google.accounts.id.disableAutoSelect()`, then show the dialog whose
     * button opens Google's account picker). `returnUrl` is the one
     * `switchAccount` was given, else the route it was called on.
     *
     * Neither `onLogout` nor the default navigation to `/` runs on the way.
     * Unset by default: `switchAccount` starts `signInWithGoogle` with
     * `{ chooser: true }`.
     */
    onSwitchAccount?: (returnUrl: string) => void;
}

export const AUTH_CONFIG = new InjectionToken<AuthConfig>('AUTH_CONFIG');
