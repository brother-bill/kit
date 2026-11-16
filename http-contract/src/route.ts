/**
 * The route-definition format: one HTTP operation, described by zod schemas,
 * from which the OpenAPI document is built (`buildOpenApiDocument`) and to
 * which a server is held (libs/contracts/docs/zod-source-of-truth.md, item 5).
 *
 * A definition carries everything the document needs and nothing the
 * document has to infer from TypeScript:
 *
 * - `operationId`, `method`, `path` (an OpenAPI path template, `{id}`),
 *   `tags`, `security`, `summary`, `description`.
 * - `params`, `query`, `headers`: zod objects, one property per parameter.
 *   A parameter's description is its schema's `.meta({ description })`.
 * - `body`: the JSON request body (or `{ schema, contentType, required }`).
 * - `responses`, keyed by status code, each with its own description, an
 *   optional body schema and media type (`text/event-stream` for SSE), other
 *   media types of the same response, and response headers.
 * - `extensions`: `x-` keys written onto the operation verbatim.
 *
 * A component is a schema with `.meta({ id })`; its descriptions and examples
 * are `.meta` too. Nothing here is zod-specific beyond the schema slots, so a
 * definition can be read by a server binding or a typed client as well.
 */
import type { z } from 'zod';

export type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

/** An OpenAPI security requirement: scheme name to scopes. `[]` on a route means public. */
export type SecurityRequirement = Readonly<Record<string, readonly string[]>>;

/** A zod object whose properties are the parameters of one location. */
export type ParameterObject = z.ZodObject;

export type MediaType = 'application/json' | 'text/event-stream' | (string & {});

export interface RouteBody<S extends z.ZodType = z.ZodType> {
    readonly schema: S;
    /** Defaults to `application/json`. */
    readonly contentType?: MediaType;
    /** Defaults to true unless the schema accepts `undefined`. */
    readonly required?: boolean;
    readonly description?: string;
}

export interface RouteResponse<S extends z.ZodType = z.ZodType> {
    readonly description: string;
    /** Absent for a response with no body. */
    readonly body?: S;
    /** Defaults to `application/json`. */
    readonly contentType?: MediaType;
    /**
     * The same response in other media types, chosen by `Accept` (a dotenv
     * `text/plain` beside the JSON): media type to its schema. `body` stays
     * the response a handler returns and `RouteResult` types.
     */
    readonly alternatives?: Readonly<Record<MediaType, z.ZodType>>;
    /**
     * Response headers, one property per header (`Retry-After`), each
     * described by its schema's `.meta({ description })`. A header is
     * `required` in the document only when its property is.
     */
    readonly headers?: ParameterObject;
}

export type StatusCode = `${1 | 2 | 3 | 4 | 5}${number}` | 'default';

export interface RouteDefinition {
    readonly operationId: string;
    readonly method: HttpMethod;
    /** An OpenAPI path template relative to the server URL: `/goals/{id}`. */
    readonly path: `/${string}`;
    readonly tags: readonly string[];
    /**
     * The operation's security. Omitted: the document's global security
     * applies. `[]`: public.
     */
    readonly security?: readonly SecurityRequirement[];
    readonly summary: string;
    readonly description?: string;
    readonly deprecated?: boolean;
    readonly params?: ParameterObject;
    readonly query?: ParameterObject;
    readonly headers?: ParameterObject;
    readonly body?: z.ZodType | RouteBody;
    readonly responses: Readonly<Partial<Record<StatusCode, RouteResponse>>>;
    /**
     * Specification extensions written onto the operation as they are
     * (`x-test-vectors`: a signing protocol's machine-readable vectors). Each
     * key starts `x-`; the value is plain JSON data.
     */
    readonly extensions?: Readonly<Record<ExtensionKey, unknown>>;
}

/** An OpenAPI specification extension's key. */
export type ExtensionKey = `x-${string}`;

/**
 * Declares a route. The identity function, typed with `const` so the schemas
 * keep their own types: `z.input<typeof createGoal.body>` is the request a
 * client sends and `z.output<…responses['201']['body']>` what it gets back.
 */
export function defineRoute<const R extends RouteDefinition>(route: R): R {
    return route;
}

/**
 * A `requires(...)` for one document's security schemes: each name is checked
 * against the schemes' keys when it compiles, and `buildOpenApiDocument`
 * checks it again against the document it builds.
 *
 *     export const requires = requirementsOf(securitySchemes);
 *     defineRoute({ ..., security: requires('cookieAuth') });
 */
export function requirementsOf<const S extends Readonly<Record<string, unknown>>>(
    _schemes: S,
): (...schemes: readonly (keyof S & string)[]) => SecurityRequirement[] {
    return (...schemes) => schemes.map(scheme => ({ [scheme]: [] }));
}

/** The body slot in its long form. */
export function routeBody(route: RouteDefinition): RouteBody | undefined {
    const body = route.body;
    if (body === undefined) return undefined;
    return '_zod' in body ? { schema: body } : body;
}

/** The value a handler receives for each slot, after validation. */
export interface RouteInput<R extends RouteDefinition> {
    params: R['params'] extends z.ZodType ? z.output<R['params']> : Record<string, never>;
    query: R['query'] extends z.ZodType ? z.output<R['query']> : Record<string, never>;
    headers: R['headers'] extends z.ZodType ? z.output<R['headers']> : Record<string, never>;
    body: R['body'] extends RouteBody<infer S> ? z.output<S> : R['body'] extends z.ZodType ? z.output<R['body']> : undefined;
}

/** The success statuses a route declares (its keys are numbers, `200`, or strings, `'200'`). */
export type SuccessStatus<R extends RouteDefinition> = {
    [K in keyof R['responses']]: K extends string | number ? (`${K}` extends `2${string}` ? K : never) : never;
}[keyof R['responses']];

/** What a handler may return for status `S`: the response schema's input, which the serializer parses. */
export type RouteResult<R extends RouteDefinition, S extends keyof R['responses'] = SuccessStatus<R>> =
    R['responses'][S] extends RouteResponse<infer B> ? z.input<B> : never;
