/**
 * A typed request built from a route definition, for a client calling the
 * route rather than serving it:
 * `routeRequest(route, { params, query, headers, body })` is the method, the
 * path with its `{id}` template filled, the query, the request headers the
 * route declares (an `Idempotency-Key`) and the body, ready to hand to any
 * HTTP client (Angular's `HttpClient` through
 * ngx-utils' `callRoute`, or `fetch`). Framework-free, like the rest of this
 * library.
 *
 * The input is each slot's `z.input`: the values as they go on the wire, so a
 * path, query or header parameter is the string a codec decodes (`intParam()` takes
 * `'42'`) and a body may leave out what its schema defaults. Nothing is
 * parsed or validated here: the server validates the request, and a caller
 * validates the response it reads.
 */
import type { z } from 'zod';
import { routeBody, type HttpMethod, type RouteBody, type RouteDefinition } from './route';

/** The input of a slot that may be left out when every property is optional. */
type SlotInput<K extends string, S> = S extends z.ZodType
    ? Record<string, never> extends z.input<S> ? Readonly<Partial<Record<K, z.input<S>>>> : Readonly<Record<K, z.input<S>>>
    : Readonly<Partial<Record<K, never>>>;

type BodyInput<B> = B extends RouteBody<infer S>
    ? B extends { readonly required: false } ? { readonly body?: z.input<S> } : OptionalWhenUndefined<S>
    : B extends z.ZodType ? OptionalWhenUndefined<B> : { readonly body?: never };

type OptionalWhenUndefined<S extends z.ZodType> = undefined extends z.input<S> ? { readonly body?: z.input<S> } : { readonly body: z.input<S> };

/**
 * What a client passes to call route `R`: `params` when the route has a path
 * template (required), `query` and `headers` (each optional unless one of its
 * parameters is required: a route requiring `Idempotency-Key` cannot be called
 * without one) and `body` (required unless the route's body is optional). A
 * slot the route does not have cannot be given.
 */
export type RouteRequestInput<R extends RouteDefinition> = SlotInput<'params', R['params']>
    & SlotInput<'query', R['query']>
    & SlotInput<'headers', R['headers']>
    & BodyInput<R['body']>;

/** A query value on the wire: one string, or one per repetition of the key (`?id=1&id=2`). */
export type QueryValue = string | readonly string[];

export interface RouteRequest {
    /** Upper case: `fetch` normalises every method but `PATCH`, which it sends as given. */
    readonly method: Uppercase<HttpMethod>;
    /** The route's path with its parameters substituted and encoded, relative to the server URL: `/goals/7`. */
    readonly url: string;
    /** The query parameters the route declares and the input gave, in the route's order. */
    readonly query: Readonly<Record<string, QueryValue>>;
    /**
     * The request headers the route declares and the input gave, by the
     * route's names and in its order. The body's media type is not among
     * them: it is `contentType`, which a client writes after these.
     */
    readonly headers: Readonly<Record<string, string>>;
    /** The body to send. Undefined when the route has none, or it is optional and was not given. */
    readonly body: unknown;
    /** The body's media type (`application/json` unless the route says otherwise). Undefined with no body. */
    readonly contentType: string | undefined;
}

const TEMPLATE = /\{([^{}]+)\}/g;

/**
 * Builds the request that calls `route` with `input`.
 *
 * - **Path**: each `{name}` in the template is replaced by
 *   `encodeURIComponent` of `params[name]`. A missing, null or empty value
 *   throws: `/goals/` would reach another route, or none.
 * - **Query**: only the keys the route's `query` object declares, in its
 *   order; a key the input leaves out (or sets to null) is not sent. An
 *   array repeats the key, OpenAPI's default (`form`, exploded) and
 *   `URLSearchParams`'; an empty one sends nothing.
 * - **Headers**: only the keys the route's `headers` object declares, in its
 *   order, by its names; one the input leaves out (or sets to null) is not
 *   sent. A header has one value: an array throws.
 * - **Body**: only when the route has one; `input.body` as given, with the
 *   route's media type.
 *
 * Numbers, booleans and bigints are written with `String()`, so a caller
 * holding a looser value than `z.input` still gets the wire form. An object
 * in a parameter throws: no route uses `deepObject`, and `[object Object]`
 * would reach the server.
 */
export function routeRequest<R extends RouteDefinition>(route: R, input: RouteRequestInput<R>): RouteRequest {
    const given = input as {
        readonly params?: Readonly<Record<string, unknown>>;
        readonly query?: Readonly<Record<string, unknown>>;
        readonly headers?: Readonly<Record<string, unknown>>;
        readonly body?: unknown;
    };
    const url = route.path.replace(TEMPLATE, (_, name: string) => {
        const value = given.params?.[name];
        if (value === undefined || value === null || value === '') throw new Error(`${route.operationId}: path parameter ${name} has no value`);
        return encodeURIComponent(scalar(route, name, value));
    });

    const query: Record<string, QueryValue> = {};
    for (const name of Object.keys(route.query?.shape ?? {})) {
        const value = given.query?.[name];
        if (value === undefined || value === null) continue;
        if (Array.isArray(value)) {
            const values = (value as readonly unknown[]).filter(item => item !== undefined && item !== null).map(item => scalar(route, name, item));
            if (values.length > 0) query[name] = values;
        } else {
            query[name] = scalar(route, name, value);
        }
    }

    const headers: Record<string, string> = {};
    for (const name of Object.keys(route.headers?.shape ?? {})) {
        const value = given.headers?.[name];
        if (value === undefined || value === null) continue;
        headers[name] = scalar(route, name, value);
    }

    const declared = routeBody(route);
    const body = declared === undefined ? undefined : given.body;
    return {
        method: route.method.toUpperCase() as Uppercase<HttpMethod>,
        url,
        query,
        headers,
        body,
        contentType: declared === undefined || body === undefined ? undefined : (declared.contentType ?? 'application/json'),
    };
}

function scalar(route: RouteDefinition, name: string, value: unknown): string {
    switch (typeof value) {
        case 'string':
            return value;
        case 'number':
        case 'boolean':
        case 'bigint':
            return String(value);
        default:
            throw new Error(`${route.operationId}: parameter ${name} is a ${typeof value}, not a string, number or boolean`);
    }
}
