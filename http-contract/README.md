# HTTP contract

`@singularity/http-contract` is the route-definition format and the OpenAPI
3.1 document builder decided in
[`libs/contracts/docs/zod-source-of-truth.md`](../../contracts/docs/zod-source-of-truth.md)
(item 6, "Where the helpers live"). It is zod-only: `zod` is its one peer, and
it has no other dependency, so any contract library can describe its
service's routes with it without loading `@singularity/contracts` (Angular,
generated clients). Compiled CommonJS and declarations live in `dist/`.

| Export | What it is |
|---|---|
| `defineRoute`, `RouteDefinition`, `RouteInput`, `RouteResult` | One operation as zod schemas, and the types a handler or a client reads off it. |
| `requirementsOf(schemes)` | A document's `requires('cookieAuth')`, checked against its schemes' names when it compiles. |
| `intParam(decoded?)`, `numParam(decoded?)`, `boolParam()` | The strict parameter codecs: `/^-?\d+$/` to a safe integer, a plain decimal to a number (each with its bounds, `intParam(z.int().min(1))`), and exactly `true`/`false`. |
| `buildOpenApiDocument(options)` | A complete OpenAPI 3.1 document from routes (`z.toJSONSchema`, registry form, with the corrections in `override`). |
| `doc```, `componentUri` | A description written like a YAML `\|` block; `#/components/schemas/<id>`. |
| `routeRequest(route, input)`, `RouteRequestInput`, `RouteRequest` | The request a client sends to call a route: method, filled path, query, declared request headers and body ([Calling a route](#calling-a-route)). |

```ts
import { buildOpenApiDocument, defineRoute, intParam, requirementsOf } from '@singularity/http-contract';
import { z } from 'zod';

const securitySchemes = { bearerAuth: { type: 'http', scheme: 'bearer' } } as const;
const requires = requirementsOf(securitySchemes);

const World = z.strictObject({ name: z.string(), population: z.int() }).meta({ id: 'World' });

export const getWorld = defineRoute({
    operationId: 'getWorld',
    method: 'get',
    path: '/worlds/{id}',
    tags: ['Worlds'],
    security: requires('bearerAuth'),   // omitted: the global security; []: public
    summary: 'One world',
    params: z.object({ id: intParam() }),
    responses: { 200: { description: 'The world', body: World } },
});

export const worldsDocument = () => buildOpenApiDocument({
    info: { title: 'Worlds', version: '1.0.0' },
    servers: [{ url: '/' }],
    tags: [{ name: 'Worlds' }],
    securitySchemes,
    security: [],
    routes: [getWorld],
});
```

The format and the builder's rules (what is a component, how parameters,
defaults, nullables, records and unions are spelled, what the build refuses)
are the decision record's "The route format" and "The document builder"; the
tests in `test/` hold each of them.

Added for the converted YAML (`libs/contracts/scripts/yaml-to-zod`), each
tested in `test/conversion.spec.ts`:

- A response's `headers` (a zod object, one property per header) and
  `alternatives` (the same response in other media types, `text/plain`
  beside JSON).
- `components`: schemas the document carries whether or not a route reaches
  them (a document's declared `components.schemas`).
- `defaultedProperties: 'optional'`: a property with a default is optional on
  both sides, as OpenAPI's `default` means it, so a component a request and a
  response share converts one way. The default, `'required'`, keeps the
  spike's rule (two ids).
- Corrections: a numeric literal is an integer `enum` (of one value too); a
  loose object is `additionalProperties: true`; a nullable inline object is
  `type: [object, 'null']`; a format beside an author's `.regex()` keeps
  `format` and that `pattern`; and what zod restates beside a `$ref` after a
  correction is dropped.
- A parameter that references a component carries no `default` beside its
  `$ref`: the Rust generator names `{ $ref, default }` (and `allOf: [$ref]`
  with one) `models::models::<Name>`, which does not compile.
- `componentIds`: a map from schema to component id, for ids kept off the
  schemas (`.meta({ id })` is still read; a held id wins). zod writes a root
  that carries an id as a bare `$ref` into `$defs`, and a tool converting one
  schema alone (nestjs-zod's Swagger cleanup) refuses that, so a library
  whose schemas consumers wrap one at a time (`libs/contracts`, for
  api-time's `createZodDto`) holds its ids here. The schemas' other metadata
  is read from zod's global registry as before.

## Calling a route

`routeRequest(route, { params, query, headers, body })` is the request that calls a
route, for any HTTP client (`fetch`; Angular's `HttpClient` through
ngx-utils' `callRoute`, which applies the same rules):

```ts
routeRequest(getWorld, { params: { id: '7' } });
// { method: 'GET', url: '/worlds/7', query: {}, headers: {}, body: undefined, contentType: undefined }
```

- **Input**: each slot's `z.input`, the wire form. A codec parameter takes
  its string (`intParam()` takes `'7'`), and a body may leave out what its
  schema defaults. `params` is required when the route has a template,
  `query` and `headers` each only when one of its parameters is (a route
  requiring `Idempotency-Key` does not compile without one), `body` unless
  the route's is optional; a slot the route lacks cannot be given.
- **Path**: each `{name}` is `encodeURIComponent(params[name])`. A missing,
  null or empty value throws (`getWorld: path parameter id has no value`).
- **Query**: only the keys the route's `query` object declares, in its
  order. An absent or null value is not sent; an array repeats the key
  (`?tag=a&tag=b`, OpenAPI's default). An object throws.
- **Headers**: only the keys the route's `headers` object declares, by its
  names and in its order; an absent or null value is not sent, and an array
  or object throws (a header has one value). The body's media type is
  `contentType`, not one of these: a client writes it after them.
- **Body**: only when the route has one, as given, with its media type
  (`application/json` unless the route says otherwise).
- `method` is upper case (`fetch` sends a lower-case `patch` as it is), and
  `url` is relative to the server URL: the caller prefixes its base.

Nothing is validated on the way out (the server validates the request) and
nothing reads the response: a caller validates what it reads.

## More than one document

The builder keeps no state between calls: each document converts its own
routes in registries of its own and carries only the components they reach,
so one process can build api-time's, discord-bot's and pmd-world's documents
side by side (the contract registry does). Two rules follow from zod:

- **A component id is unique in the process**, across every document loaded.
  `.meta({ id })` ids live in zod's global registry, and zod lets a second
  schema take an id silently (`componentIds` refuses one id for two schemas
  within a document). The builder refuses a document that reaches two schemas sharing
  an id, but it cannot see a clash between documents that never meet, so
  name a service's components for it (`World`, not `Response`).
- **A schema shared by two documents converts the same in both**, and so may
  be imported by either.

A refusal names the document by its `info.title`:
`http document "Worlds": getWorld has tag Nope, which the document does not declare`.

## Users

- `libs/contracts`: api-time's routes, components and security schemes
  (`src/http/`), built into the committed document `openapi/bundled.yaml`
  (`pnpm run generate:document`), with its ids in `componentIds`.
- `libs/kit/auth-contract` for api-time's auth routes (`/auth/*`), which
  libs/contracts re-exports into that document and ngx-auth calls through
  ngx-utils' `callRoute`.
- `libs/contracts` again for discord-bot's announce endpoint and probes
  (`src/discord-bot/`), built into `openapi/discord-bot.yaml` beside
  api-time's, with ids of its own (`DiscordBotHealth`).
- `libs/pmd-shared/pmd-contracts` for pmd-world's own HTTP routes (`/worlds`,
  `/population`, `/health`, `/version`: `src/world-http.ts`), which
  `libs/contracts` builds into `openapi/pmd-world.yaml`
  (`src/pmd-world/registry.ts`). pmd-contracts depends on this library, so
  the pmd-world image builds it first (`Dockerfile.pmd-world.prod`).

## Checks

```bash
pnpm run build       # sealed with a build receipt (scripts/library-build-receipt.mjs)
pnpm run test        # builds, then node:test over test/ (and the compiled entry point)
pnpm run typecheck   # tsconfig.json and tsconfig.spec.json
pnpm run lint
```

A consumer that compiles against `dist/` (libs/contracts' own build) runs the
freshness guard first, as every compiled library's does.
