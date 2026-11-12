# ngx-utils

Shared Angular utilities, including privacy-safe PostHog analytics.

## Analytics

Analytics contracts come from `@singularity/contracts/analytics-events`; funnel
event names and property types remain type-only imports. The public ngx-utils
barrel and `ClientFunnelEvent` API are unchanged. Both package build configurations
resolve this dependency to `libs/contracts/dist/src/analytics-events.d.ts`,
keeping dependency source out of ng-packagr.

Provide `UTILS_CONFIG` with `POSTHOG_KEY` and `POSTHOG_HOST`, then run
`posthogProvider()` through an Angular app initializer. Analytics is a no-op
in development and on the server; SDK failures never interrupt the app.

`POSTHOG_MODE` defaults to `app`, retaining PostHog's default persistence.
`marketing` uses memory persistence, respects DNT and opts out for GPC.
Both modes use `person_profiles: 'identified_only'`, mask all element text
and attributes, and mask recording inputs and text. Click autocapture remains
enabled. The send hook strips URL credentials, fragments and query keys outside
`ATTRIBUTION_PARAMS`, including nested initial URL properties. It removes
`$el_text`, element text and the entire `$elements_chain` to avoid encoded text leaks.

Use `identify(userId, setOnce?)` after authentication (the shared
`analyticsDistinctId` matches server identities), `reset()` on sign-out,
`capture(event, props)` for typed client funnel events, and `distinctId()` for
an optional current id. Initialize before calling these methods. Keep sensitive
information out of event values and identify properties.

## Attribution handoff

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

From the repository root, build existing prerequisites in order (no SDK
regeneration is required):

```bash
pnpm --filter @singularity/contracts run build
```

The root target runs those prerequisites through Turbo. Disable cache reads and
writes to prove all packaging commands execute:

```bash
pnpm run build:ngx-utils --dry=json
pnpm run build:ngx-utils --cache=local:,remote:
```

The graph is contracts → ngx-utils → ngx-ui, ngx-auth, ngx-sky. ngx-utils
depends on no other ngx lib, and must not: ngx-ui imports it (audit LIB-14),
so an import of ngx-ui here would be a package cycle. ngx-utils does not depend on
ngx-auth (it dropped that peer with its unused SSE client, audit LIB-03), so a
consumer needs neither ngx-auth nor its peers. Nor does it read feature flags:
its unused `FlagsService` went in the same audit, so the first frontend that
needs a runtime flag adds a `GET /flags` reader. Artifacts live in `dist/libs/ngx-utils` at the workspace
root. From `libs/ngx-utils`:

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
Runtime checks require the narrow analytics import and reject contracts-root
imports, bundled schemas and source/dist-relative dependency specifiers. E2E is
left to CI for fleet jobs.

## Marketing stats comparison (2026-10-14)

After building prerequisites, `pnpm exec ng build --configuration production
--stats-json` from `apps/tt-marketing` passed before and after this import change:
480.53 kB initial, 124.35 kB estimated transfer, with identical emitted outputs.
Before, attribution and PosthogService resolved through contracts root → generated
schemas → Zod/Zodios. After, both resolve directly to `analytics-events.js`,
which has no imports; root, schemas, Zod and Zodios disappear from stats inputs.
The current consumer tree-shakes analytics from emitted browser outputs in both
runs, so these results do not reproduce ticket 1's recorded budget failure or
723,403 bytes of schemas/dependencies. Ticket 3 provides the final consumer gate.
The production build still reports the analytics CommonJS warning and component
style warnings for grid-table (11.16 kB) and grid-calendar (11.98 kB), each above
its 10 kB warning budget; no error budget failed in this checkout.

## Confirmed failure and configuration boundary

At unchanged revision `954191d4e115699b52abe978569f08c0cad8aa93`, both commands
below failed before configuration changes:

```bash
# Working directory: libs/ngx-utils
pnpm exec ng build ngx-utils --configuration production
pnpm exec ng build ngx-utils --configuration development
```

Resolved versions: TypeScript 5.9.3, ng-packagr 21.2.5, Angular compiler-cli
21.2.15 and Angular CLI 21.2.13. The error was:

```text
TypeError: Cannot destructure property 'pos' of 'file.referencedFiles[index]' as it is undefined.
    at getReferencedFileLocation (typescript/lib/typescript.js:126740:10)
    at fileIncludeReasonToDiagnostics (typescript/lib/typescript.js:133580:31)
    at processReason (typescript/lib/typescript.js:130143:62)
    at Array.forEach (<anonymous>)
    at createDiagnosticExplainingFile (typescript/lib/typescript.js:130095:42)
    at typescript/lib/typescript.js:130046:11
    at Array.forEach (<anonymous>)
    at Object.getCombinedDiagnostics (typescript/lib/typescript.js:130044:70)
    at getProgramDiagnostics (typescript/lib/typescript.js:127993:57)
    at getSemanticDiagnosticsForFile (typescript/lib/typescript.js:128024:7)
```

A Node inspector session paused on the exception without modifying the
installed toolchain. The underlying diagnostic was **TS6059**, for
`libs/contracts/generated/angular/index.ngtypecheck.ts` outside ng-packagr's
`libs/ngx-utils/src` rootDir. The failing reference location was index 0 on
`libs/contracts/generated/angular/index.ts`, whose `referencedFiles` was empty.
Angular adds shim references during program construction and restores original
references; TypeScript crashed while explaining the out-of-root shim inclusion.
Plain TypeScript with ng-packagr's rootDir exposes TS6059 directly.

The inherited aliases resolved contracts/angular and ngx-auth to their
`index.ts` sources, pulling contracts, auth and transitively ngx-ui into the
package compilation. This reproduced on unchanged HEAD and is not evidence
against the originating implementation. Prerequisites built successfully using
their existing scripts; missing declaration outputs are a separate prerequisite
error, not the observed reference-location crash.

`tsconfig.build.json` follows ngx-auth's packaging boundary: dependencies resolve
to emitted declarations, and both Angular build configurations select it
(production through `tsconfig.lib.prod.json`, retaining partial compilation).
Editor, application and unit-test source aliases remain inherited in the normal
library/spec configurations. The parsed library inputs also included
`src/test-setup.ts`, which imports Vitest and accesses `window`; packaging
explicitly excludes it along with specs/tests. ng-packagr narrows its entry
roots to `src/index.ts`, so this setup file was not the identified crashing
reference. No strictness relaxation, global alias changes or toolchain patch is
needed.
