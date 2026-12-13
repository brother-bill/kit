# ngx-auth

Shared Angular authentication services, guards, configuration and interceptor.

## Usage

ngx-auth has one session model: httpOnly cookies the API sets. No token is
ever readable by script, and there is no bearer transport.

```ts
// app.config.ts
providers: [
    provideHttpClient(withInterceptors([authInterceptor])),
    { provide: AUTH_CONFIG, useValue: { apiBaseUrl: '/api' } satisfies AuthConfig },
    provideAppInitializer(authProvider()), // restores the session on start
],
```

- **`SessionStore`** owns the session: it restores it from the cookies,
  retries the restore through an outage (at once when `ApiAvailabilityService`
  reports the API back, else after 5, 15, 30, then every 60 s), renews it every
  10 minutes, and ends it on logout or a refused refresh. Its `status` signal
  is `'restoring' | 'signed-in' | 'signed-out' | 'unreachable'`;
  `unreachable` means a restore failed with anything but a 401 and has no
  answer yet. An outage never publishes signed out.
- **Keep-alive.** While `status` is `signed-in`, the store refreshes every 10
  minutes. A 401 means the refresh token was refused (revoked, expired,
  signed out elsewhere): the session ends as a refused interceptor refresh
  does (`expireSession`, `AuthConfig.onSessionExpired`). Any other failure
  makes `status` `unreachable`, keeps the user published (guards keep their
  answer), and retries through the restore's ladder until `currentUser()`
  answers.
- **Logout.** `logout()` publishes signed out only once the server has
  answered: a success, or a 401 (no session left to clear). Any other
  failure (offline, a 5xx) leaves the cookies set, so a reload would sign
  straight back in. The store therefore keeps the user signed in, renewal
  goes on, nothing navigates, and `logoutState` (`'idle' | 'signing-out' |
  'failed'`) becomes `failed`. **An app must show that failure** ("you are
  still signed in on this browser") and offer another try, never paint
  signed out over it: on a shared computer, the next person would inherit
  the session. `failed` clears when another logout starts or the session is
  published signed out some other way. Do not make a `logout` endpoint
  swallow its error into a success; the store can then no longer tell.
- **`AuthService`** is api-time's sign-in flows (Google, Twitch, ID token),
  identities and pending links, delegating session state to the store. It
  has no token accessor. `authResolved$` (what guards read) stays silent
  until a restore has a definitive answer.
- **`authInterceptor`** sends credentials to `apiBaseUrl` only and answers a
  401 by refreshing through the store once, then retrying. A refused refresh
  ends the session (`AuthConfig.onSessionExpired` runs); it never navigates.
- **`AuthFetch`** is the interceptor for `fetch`, for what `HttpClient`
  cannot do well (a streamed SSE answer): `inject(AuthFetch).fetch(url, init)`
  sends credentials to `apiBaseUrl` only and answers a 401 by refreshing once,
  then sending the request again (so its body must be re-sendable: a string,
  `Blob` or `FormData`, not a stream). A refused refresh ends the session and
  resolves with the 401. Any other refresh failure rejects and keeps the
  session. Never call `fetch` on the API directly: an access cookie that lapsed
  in a background tab (the 10-minute renewal is throttled there) then surfaces
  as a bare 401.
- **`AuthGuard` / `UnauthGuard`** wait for `authResolved$`.

`signInWithIdToken(idToken, { includeAuthResult: true })` resolves to
`'linked'`, `'link_mismatch'` or `undefined`; the tokens in the response body
are discarded. **pmd-online calls it** (its Google Identity Services
credential, `apps/pmd-online/src/app/core/services/auth/pmd-auth.service.ts`,
with `GoogleSignInAuthResult`): it lives in a submodule, so search every
submodule before calling an export here uncalled (#1585 removed both and
broke that build).

A flow's return URL travels through the API (`signInWithGoogle(returnUrl)`),
never web storage: the restore reads nothing from `sessionStorage` and
navigates nowhere on its own. After a logout, `AuthConfig.onLogout` runs in an injection
context instead of the default `navigate(['/'])`.

### Accounts: who is signed in, switching, another tab's change

The behaviour half of the shared account menu (#6529; the design is
singularity's `guidelines/platform/account-management.md`). The
visible menu is ngx-ui's; ngx-auth does not depend on ngx-ui, so an app wires
the two together.

- **`account`** (on `AuthService` and `SessionStore`) is a signal of who is
  signed in, `{ id, name, email }`, or `null`. It follows the published user
  (a profile change too), and an outage keeps the account published before.
  Read it instead of re-deriving it from `currentUser$`. A user type of an
  app's own endpoints is read the same way (`sessionAccountOf`): `name` or
  `email` it lacks is `null`, and a user with no `id` has no account.
- **Google's account chooser.** `signInWithGoogle(returnUrl, { chooser: true })`
  adds `prompt=select_account` to the start,
  `/api/auth/google?origin=…&returnUrl=…&prompt=select_account`. Without it
  (the default) nothing changes, and Google reuses the account its own
  browser session prefers, often with no screen at all, which is why clearing
  our cookies does not change the account. api-time's `GET /auth/google`
  honours `prompt=select_account` (that one value; any other is ignored, never
  forwarded to Google) and carries it through the cross-origin bounce. Until
  an api-time with it is deployed, the parameter is sent and ignored: harmless,
  but Google may still pick the same account. It is not an
  `@singularity/auth-contract` route: the start is a browser navigation.
- **`switchAccount(returnUrl?)`** ends this app's session, then signs in again
  with the chooser. It does not sign the user out of Google and touches no
  other host's session.
  1. It logs out through the store (`SessionStore.logoutThen`), so the old
     session's refresh token is revoked: a new sign-in over it would leave
     that token valid.
  2. Only once the server confirmed it (a success, or a 401, as `logout()`
     treats them) it calls `signInWithGoogle(returnUrl, { chooser: true })`.
     `returnUrl` defaults to the current route.
  3. **`AuthConfig.onLogout` and the default `navigate(['/'])` do not run in
     between**: on admin.tahatime.com `/` is the guarded console, which would
     sign straight back in with Google's preferred account.
  4. A failed logout navigates nowhere: the user is still signed in and
     `logoutState` is `failed`, for the app to show as for `logout()`.

  A user who cancels at Google comes back signed out with `?auth=denied`.
  **An app whose sign-in is not the redirect flow** sets
  `AuthConfig.onSwitchAccount(returnUrl)`: it runs, in an injection context,
  after the confirmed logout instead of leaving for Google. pmd-online signs in
  through Google Identity Services, so its hook calls
  `google.accounts.id.disableAutoSelect()` and opens its own sign-in dialog,
  whose button opens Google's account picker.
- **Another tab's change.** Every tab on a host shares one cookie jar, so when
  tab B signs in as someone else or signs out, tab A's requests already go out
  under B's session. The store keeps one localStorage key per origin,
  `SESSION_ACCOUNT_KEY` (`singularity-auth:session-account`), holding
  `{"id":<account id>}` and nothing else (never a credential, an email or a
  name). A tab writes it whenever it publishes a definitive answer and removes
  it when the answer is signed out; an outage writes nothing. The browser
  fires `storage` only in the other tabs. A tab whose key now names another
  account than the one it holds (or none, or whose storage was cleared)
  restores: `status` is `restoring` and guards wait, then the answer is
  published. **An outage still never publishes signed out**: the restore
  turns `unreachable`, the old account stays, and the retry ladder goes on.
  Then **`accountChanged$`** (on both) emits `{ previous, account }`, after
  the new user is published and `authResolved$` has settled, so a listener
  reads the new state. It also emits when an app's own `restore()` (a
  re-check: pmd-online's save answers naming another account) finds another
  account. It never emits for the first restore or for this page's own
  sign-in, logout or expiry. Act on it: client-time re-reads permissions and
  re-runs the guard on the current URL; pmd-online reloads saves. Say what
  happened in a polite status message ("You're now signed in as … (changed in
  another tab)", "You were signed out in another tab"), and navigate only off
  a page now closed to the account. The event can arrive a round trip late,
  so data that belongs to one account still checks every answer (as
  pmd-online's saves do) rather than trusting it to arrive first.

### api-time's routes

ngx-auth calls api-time's auth routes through ngx-utils' `callRoute`, sent to
`AuthConfig.apiBaseUrl`, where `authInterceptor` sends them credentials. The
routes it calls are a small zod-free table in `src/lib/auth-routes.ts`:
each route's operation id, method, path and body media type, copied from
[`@singularity/auth-contract`](../auth-contract/README.md)'s definitions.
`auth-routes.ts` also lists the `AuthFlowResult` values that
`readAuthFlowResult` accepts. From the contract, ngx-auth's source takes
**types only** (`import type`).

That keeps zod out of every app's initial bundle. An app loads ngx-auth at
startup (`authProvider`, `AuthService`, `SessionStore`'s default endpoints),
and the contract builds its routes from zod schemas when it loads, so one value
import from it puts zod and every auth route and schema in the initial chunk.
That happened in #1778, which took client-time's initial bundle from 806 kB to
1.27 MB, past its 1.05 MB budget. `eslint.config.mjs` rejects a value import of
`@singularity/auth-contract` or `zod` outside specs. `auth-routes.spec.ts`, which
is not bundled, holds the table to the contract (operation id, method, path,
body, the enum's values), so a contract change fails a test rather than a
request. A route ngx-auth newly calls goes in that table and that spec.

ngx-auth does not use `@singularity/contracts` or its generated client, so an
app needs no `provideApi(...)` for ngx-auth's sake. A spec that answers for the
server does it over HTTP (`provideHttpClientTesting`), or swaps the session's
endpoints with `provideSessionEndpoints`.

### Another session endpoint

The store asks api-time's `/auth/current-user`, `/auth/refresh` and
`/auth/logout` by default. An app whose session lives elsewhere swaps them,
and the interceptor refreshes through them too, so no `HttpBackend` bypass is
needed:

```ts
provideSessionEndpoints<BotUser>(() => {
    const http = inject(HttpClient);
    return {
        currentUser: () => http.get<BotUser>('/api/me'),
        // Mark the refresh, or a refused refresh is answered with another one
        // (a URL containing /auth/refresh is recognised without it).
        refresh: () =>
            http.post('/api/session/refresh', null, {
                context: new HttpContext().set(SKIP_SESSION_REFRESH, true),
            }),
        logout: () => http.post('/api/session/logout', null),
    };
}),

// Read it typed with that user:
const session = injectSessionStore<BotUser>();
session.init();
```

## Building

From the repository root, build the library and its workspace prerequisites:

```bash
pnpm run build:ngx-auth
```

Turbo's dependency graph builds auth-contract (after the http-contract it
compiles against) and ngx-utils before ngx-auth. ngx-utils supplies API availability state for auth
recovery and is declared as both a workspace peer and a development build
prerequisite. ngx-auth does not depend on ngx-ui (audit LIB-14), so an app
using it needs none of the UI kit's peers (`@angular/aria`, `@angular/cdk`,
`@angular/forms`).

Only library packaging uses `tsconfig.build.json` and emitted dependency
declarations: `libs/kit/auth-contract/dist/index.d.ts` and
`dist/libs/kit/ngx-utils/types/singularity-ngx-utils.d.ts`. These outputs must
exist before running Angular directly. No contracts build or SDK generation is
needed.

After building prerequisites, from `libs/kit/ngx-auth`:

```bash
pnpm run build
pnpm exec ng build ngx-auth --configuration=development
pnpm run test
pnpm run test:watch
pnpm run test:coverage
```

Production packaging uses partial Angular compilation and disables declaration
maps. Both configurations write to `dist/libs/kit/ngx-auth`. auth-contract is a
workspace peer dependency and remains external to the package.

Application, editor and unit-test checks continue resolving workspace source
through `tsconfig.lib.json` / `tsconfig.spec.json`; they do not require the
packaged auth-contract or ngx-utils outputs. Run `pnpm exec eslint .` and typecheck each of
`tsconfig.lib.json`, `tsconfig.build.json`, `tsconfig.lib.prod.json` and
`tsconfig.spec.json` with `pnpm exec tsc --noEmit -p <config>`.
