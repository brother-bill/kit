# ngx-utils

Shared Angular utilities, including privacy-safe PostHog analytics.

## Analytics

ngx-utils will be published and the API contract (`@singularity/contracts`)
will not, so it imports no contract, no other workspace library and no app
(`ngx-ui/no-private-imports`, which singularity's shared ESLint base turns on
for this package). The app brings its analytics contract:

- `ANALYTICS_CONTRACT` (no default): `attributionParams`, the only query keys
  that survive URL sanitising, and `distinctId(userId)`, the signed-in user's
  analytics identity. tahatime's apps provide `ATTRIBUTION_PARAMS` and
  `analyticsDistinctId` from `@singularity/contracts/analytics-events`
  (`src/app/core/analytics/funnel-analytics.ts` in tt-budget and tt-marketing).
- The event map: `PosthogService<Events>` types `capture(event, props)` by it,
  e.g. `Pick<FunnelEventProperties, ClientFunnelEvent>`. Name it in the type
  you inject, `const analytics: PosthogService<Events> = inject(PosthogService)`
  (a bare `inject` infers `any` for a generic class); without a map, nothing
  can be captured.
- `createAttribution(attributionParams)` binds the handoff below to the same
  allowlist.

Provide `UTILS_CONFIG` with `POSTHOG_KEY` and `POSTHOG_HOST` and
`ANALYTICS_CONTRACT`, then call
`inject(PosthogService).initPosthog()` from an app initializer (after any
consent or opt-out check). Analytics is a no-op
in development and on the server; SDK failures never interrupt the app.

`POSTHOG_MODE` defaults to `app`, retaining PostHog's default persistence.
`marketing` uses memory persistence, respects DNT and opts out for GPC.
Both modes use `person_profiles: 'identified_only'`, mask all element text
and attributes, and mask recording inputs and text. Click autocapture remains
enabled. The send hook strips URL credentials, fragments and query keys outside
the contract's `attributionParams`, including nested initial URL properties. It removes
`$el_text`, element text and the entire `$elements_chain` to avoid encoded text leaks.

Use `identify(userId, setOnce?)` after authentication (the contract's
`distinctId` matches server identities), `reset()` on sign-out,
`capture(event, props)` for typed client funnel events, and `distinctId()` for
an optional current id. Initialize before calling these methods. Keep sensitive
information out of event values and identify properties.

## Attribution handoff

`createAttribution(attributionParams)` returns these, bound to that allowlist;
a key outside it is never read from a URL, stored or forwarded.

- `captureAttributionFromUrl(url)` stores allowlisted first-touch params in
  localStorage for 30 days. A visit without attribution does not reserve a touch.
- `readAttribution()` returns `{ params, expiresAt, distinctId? }` or `undefined`.
- `decorateAppUrl(href)` adds stored params and the current anonymous PostHog id
  as `ph_did` (falling back to a stored handoff id).
- `consumeHandoffParams(url)` stores attribution and `ph_did`, returning an
  absolute URL with those params removed. `ph_did` is kept only in posthog-js's
  anonymous-id shape (a UUIDv7) and each attribution value only up to 128
  characters; anything else is dropped, not truncated, and stored values are
  re-checked on read. Other params and the fragment remain.
  Use the returned URL to replace browser history before initializing analytics;
  pass the stored `distinctId` as `POSTHOG_BOOTSTRAP_DISTINCT_ID` to preserve the
  anonymous journey across sites. Bootstrap ids are marked unidentified.

Helpers tolerate SSR, malformed URLs and unavailable storage. DNT/GPC prevents
storage reads/writes and decoration; handoff URLs are still cleaned. First-touch
expiry is fixed, not extended by subsequent visits or handoffs.

## Money

`format/money` is the one money formatter (audits LIB-07, TTB-08): en-US,
cached `Intl.NumberFormat`s, no Angular, so an app shell can import it.
`formatMoney` is USD; `formatMoneyIn(amount, code, { fractionDigits })` is an
amount in a record's own ISO 4217 currency, with `fractionDigits` of `2`
(forced cents), `0` (whole units) or `'currency-default'`. An amount that
rounds to zero never prints a minus ("$0.00", not "-$0.00").

Templates use `MoneyPipe` (`| money`), the same formatter with the same
arguments: `{{ amount | money }}`, `{{ amount | money : account.currency }}`,
`{{ total | money : code : 0 }}`. A missing amount prints nothing, not
"$0.00". Prefer it to Angular's `| currency`, which follows `LOCALE_ID` and
its own digit rules, so the same amount could read two ways on one screen.
`lib-currency-cell` in ngx-ui copies the forced-cents case by hand (written
when ngx-ui could not import this lib; since LIB-14 it can); change both
together until it calls this one.

## Storage

`LIB_STORAGE` is the one place the libs persist a preference: `getItem` /
`setItem` over the document's `localStorage` that never throw (a sandboxed
iframe or blocked site data reads as nothing saved and drops writes; audit
LIB-11). `persistedSignal(key, { initial, version, parse })` is a
`WritableSignal` saved through it as versioned JSON. Specs and stories provide
`{ provide: LIB_STORAGE, useClass: LibMemoryStorage }`. `ThemeService` here and
ngx-ui's UI scale, gamepad bindings and `[libResizable]` all use it. Moved from
ngx-ui with audit LIB-14; ngx-ui re-exports it for one release.

## Networking

No UI; ngx-ui's banners render them. Moved from ngx-ui with audit LIB-14,
which re-exports the names it had for one release; import them from here.

- `provideApiAvailability(config)` + `apiAvailabilityInterceptor`:
  `ApiAvailabilityService.state` is `available`, `checking` (a probe of
  `healthPath` is in flight), `offline` or `outage`. One failing endpoint is
  not an outage until the health probe fails too. ngx-auth's session store
  watches it to retry a restore once the API is back. Shown by
  `lib-api-availability-banner`.
- `ConnectionQualityService`: `slow` while an API call (`trackLatency`) or a
  chunk is in flight past `CONNECTION_QUALITY_CONFIG.slowAfterMs`, when enough
  recent operations were slow or failed, or after a lazy chunk failed. Kept
  apart from availability: a slow API is still `available`.
- `provideConnectionHealth(config)` + `connectionHealthInterceptor`:
  `ConnectionHealthService.state` is `ok`, `slow` or `unreachable`, judged by
  `judgeConnection` from recent samples of the app's own origin, the API and a
  CDN. Shown by `lib-connection-health-banner`.
- `withChunkLoadRetry(routes)` retries a lazy route's failed chunk;
  `provideChunkLoadRecovery()` records a navigation whose chunk never arrived
  (`ChunkLoadRecoveryService.failedUrl`, `retry()` loads it as a new
  document). Shown by `lib-page-load-error`.

## Calling a route

`callRoute(http, route, input, { context, baseUrl })` calls a route defined
in `@singularity/http-contract`'s format through `HttpClient`, observing the
whole response (`Observable<HttpResponse<unknown>>`, a JSON body). It is a
`send` for pmd-online's `pmdCall`:

```ts
private readonly http = inject(HttpClient);
private readonly baseUrl = inject(ROUTE_BASE_URL);

pmdCall(context => callRoute(this.http, pmdGetSave, { query: { slot } }, { context, baseUrl: this.baseUrl }), options);
```

- `input` is each slot's `z.input`, as http-contract's `routeRequest` types
  it, and the request follows its rules: the path template filled and
  encoded, only the declared query keys and request headers (a route
  requiring `Idempotency-Key` does not compile without `headers`), a body
  only when the route has one, with the route's `Content-Type`.
- `ROUTE_BASE_URL` is where the paths resolve (`/api`,
  `https://api.example.com/api`). Its default, `''`, is this origin, so a
  missing provider never sends a request (or a cookie) to another host.
  callRoute takes it as `baseUrl` rather than reading it: it is called where
  there is no injection context (`pmdCall` subscribes `send` again after a
  session renewal), and an interceptor adding it would have to run before
  every interceptor that decides by URL (credentials, the offline build).
- Nothing is sent until it is subscribed, each subscription sends again, and
  a request that cannot be built (a path parameter with no value) errors
  the observable. Response validation is the caller's.
- ngx-utils will be published and http-contract stays private for now, so it
  does not import it: a route is read by its shape (`CallableRoute`, which
  every `RouteDefinition` has), with zod's types only (`zod` is an optional
  peer). Change the request rules in both libraries together.

## Server-sent events

`resumableEventSource({ url, events, staleMs })` is the one SSE client (audit
CT-02). It is for a server that numbers events with `seq` and replays after a
cursor, as api-time's fleet streams do (`/admin/fleet/stream` and
`/admin/fleet/jobs/:id/stream`). It authenticates with the session cookie
(`withCredentials`); `EventSource` cannot send a header, and a token in the
query string would end up in access logs. Nothing connects until `start()`.

- `url(cursor)` builds each attempt's URL, so a reconnect resumes from the last
  `seq` seen. The browser's own retry is never used, because it reopens the
  first URL and replays from there.
- `events` maps names to handlers taking the parsed payload, or `undefined`
  for non-JSON. A payload `seq` at or below the cursor is a duplicate and is
  dropped. A higher one moves the cursor. A handshake whose `seq` is not a
  position (`hello`) is declared `{ cursor: false, handle }` and may call
  `setCursor` itself.
- Errors reconnect on a capped backoff (1 s up to 30 s, reset once live). A
  hidden tab holds no socket and no timer. `staleMs` reports silence as
  `stale`.
- `retryHttpErrors: false` makes an HTTP error final (`closed`). `liveOnOpen`
  makes a quiet stream live before its first event. `end()` closes the stream
  for good when the server says it is finished.

State is a signal: `idle`, `connecting`, `live`, `stale`, `retrying`
(`retryAt`), `suspended`, `closed` or `ended`.

## Polling while visible

`pollWhileVisible(tick, intervalMs)` is the one timer poll (audit CT-03). It
skips a tick while the tab is hidden and catches up once on return, only if a
tick was missed. `tick` decides whether to fetch, so the same helper is the
fallback behind a live stream: poll only while the stream is not `live`. It
returns its stop function. Use it in place of a hand-rolled `setInterval` plus
a visibility check.

## SEO head

One head service for every site (audit TTM-04). A page's head is a
`RouteSeo`: `title`, `description`, `canonical`, `robots`, `sharing` (the
page's own `og:`/`twitter:` title, description and URL) and `jsonLd`.
`SeoService.apply(seo)` upserts each field that is present and REMOVES each
one that is absent, so no page inherits another's tags or the landing head a
static `index.html` ships. Two exceptions: an absent `title` leaves the
current one (a component owns it), and site-wide tags (`og:site_name`,
`og:image`, `twitter:card`, a static JSON-LD block without the
`seo-json-ld` id) are never touched.

- **Prerendered sites** (tt-marketing): call `inject(SeoService).apply(...)`
  from each page component's constructor, so the head is serialized into that
  route's HTML.
- **Client-rendered sites** (client-time): put a `RouteSeo` on each route's
  `data.seo` and add `provideRouteSeo()` to the app providers. On every
  `NavigationEnd` it merges the activated chain's `data.seo`, parent first
  (`resolveRouteSeo`, independent of `paramsInheritanceStrategy`). A page whose
  head comes from a response claims it with
  `RouteSeoService.resolvedFor(path, seo)`; the claim applies only while the
  URL path is `path`, and `releaseResolved(path)` drops it.

The built output is checked by the root `scripts/check-seo.mjs <app>` (each
app's `pnpm run seo:check`; its tests are `pnpm run test:seo`).

## Build and verify

ngx-utils has no workspace prerequisites to build. Disable Turbo's cache reads
and writes to prove all packaging commands execute:

```bash
pnpm run build:ngx-utils --dry=json
pnpm run build:ngx-utils --cache=local:,remote:
```

The graph is ngx-utils → ngx-ui, ngx-auth, ngx-sky. ngx-utils
depends on no workspace library, and must not: it will be published and
`@singularity/contracts` will not (the consuming app provides the analytics
contract, above), and ngx-ui imports it (audit LIB-14),
so an import of ngx-ui here would be a package cycle. ngx-utils does not depend on
ngx-auth (it dropped that peer with its unused SSE client, audit LIB-03), so a
consumer needs neither ngx-auth nor its peers. Nor does it read feature flags:
its unused `FlagsService` went in the same audit, so the first frontend that
needs a runtime flag adds a `GET /flags` reader. Artifacts live in `dist/libs/kit/ngx-utils` at the workspace
root. From `libs/kit/ngx-utils`:

```bash
pnpm run build
pnpm exec ng build ngx-utils --configuration development
pnpm exec ng build ngx-utils --configuration production
pnpm exec eslint .
pnpm exec tsc --noEmit -p tsconfig.lib.json
pnpm exec tsc --noEmit -p tsconfig.spec.json
pnpm exec tsc --noEmit -p tsconfig.build.json
pnpm exec tsc --noEmit -p tsconfig.lib.prod.json
pnpm run test
pnpm run test:packaging
```

Run production last before `test:packaging`: development intentionally uses full
Angular compilation, whereas the published production package must retain
partial declarations for the consumer linker. Packaging tests inspect compiler
inputs, dependency declaration resolution, all public exports, consumer
TypeScript diagnostics (including typed client event capture with declaration
checking enabled), external imports and partial Angular output. The consumer
uses only emitted workspace declarations and installed peer declarations.
Runtime checks reject any `@singularity/contracts` import, bundled schemas and source/dist-relative dependency specifiers. E2E is
left to CI for fleet jobs.

Packaging resolves workspace dependencies to emitted declarations
(`tsconfig.build.json`); resolving them to source pulls files outside
ng-packagr's rootDir and crashes TypeScript while reporting TS6059.
