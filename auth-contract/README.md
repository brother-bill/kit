# Auth contract

`@singularity/auth-contract` is api-time's auth routes (`/auth/*`) as
[`@singularity/http-contract`](../http-contract/README.md) route definitions,
the components they reach, and api-time's error body (`ErrorResponse`). It is
framework-free: `zod` is its one peer and http-contract its one dependency, so
a client calls these routes without loading `@singularity/contracts` (Angular,
the generated client). Compiled CommonJS and declarations live in `dist/`.

| Export | What it is |
|---|---|
| `getCurrentUser`, `refreshToken`, `logout`, `authenticateWithGoogleIdToken`, ... and `authRoutes` | Every `/auth/*` route, and the list of them. |
| `UserPublic`, `AuthIdentity`, `AuthProviderName`, `AuthFlowResult`, `PendingLink`, ... | The components those routes reach, each a zod schema and its type. |
| `ErrorResponse`, `ValidationError`, `errorEnvelope` | api-time's error body, which every api-time route answers a refusal with. |

## One object, two packages

`libs/contracts` builds api-time's document and binds api-time's handlers, and
it re-exports these very objects: `src/http/auth/routes.ts` and
`src/http/auth/schemas.ts` name each one, and `src/http/common/schemas.ts`
re-exports the error body. A component id is held per object (the registry's
`componentIds`), so `schemas.UserPublic`, `httpRoutes.auth.getCurrentUser` and
`openapi/bundled.yaml` are what they were before the routes moved here
(`src/auth-contract.test.ts` in contracts holds that). Change a route or a
schema here, then run contracts' `pnpm run generate:document`, exactly as for a
route defined in contracts.

The error body is here rather than in contracts because the auth routes answer
with it and this package cannot import contracts. Another api-time contract
library that moves out of contracts imports it from here.

## Users

- `libs/contracts`: api-time's document and `httpRoutes.auth`, re-exported.
- `libs/kit/ngx-auth`: the session's requests (current user, refresh, logout) and
  the sign-in and identity calls, sent through ngx-utils' `callRoute` to
  `AuthConfig.apiBaseUrl`.

## Checks

```bash
pnpm run build       # sealed with a build receipt (scripts/library-build-receipt.mjs)
pnpm run test        # node:test over test/, and the compiled entry point (build first)
pnpm run typecheck   # tsconfig.json and tsconfig.spec.json
pnpm run lint
```

Like pmd-contracts, the build resolves `@singularity/http-contract` as a
package, to its `dist/`: Turbo's `^build` builds it first. Every app and lib
tsconfig that maps workspace libraries to source maps this one too
(`tsconfig.base.json`, pmd-online's and mediabot's own `paths`).
