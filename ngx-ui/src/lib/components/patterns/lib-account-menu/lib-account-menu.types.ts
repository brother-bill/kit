/**
 * Where a sign-out the menu asked for stands.
 *
 * The same values as ngx-auth's `LogoutState` (`AuthService.logoutState`),
 * spelled out here because ngx-ui must not depend on ngx-auth: an app binds
 * `[signOutState]="auth.logoutState()"` directly.
 *
 * - `idle`: nothing in progress.
 * - `signing-out`: the server has not answered yet. Every item is disabled.
 * - `failed`: the server did not confirm. The session is still live on this
 *   browser, so the menu says so and offers another try; it never looks
 *   signed out.
 */
export type LibAccountSignOutState = 'idle' | 'signing-out' | 'failed';
