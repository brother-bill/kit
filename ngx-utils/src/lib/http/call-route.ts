/**
 * One HTTP call to a typed route definition (`@singularity/http-contract`'s
 * format), through `HttpClient`: the request http-contract's `routeRequest`
 * builds, sent, observing the whole response. It replaces a generated
 * client's service method for callers moving off one:
 *
 * ```ts
 * private readonly http = inject(HttpClient);
 * private readonly baseUrl = inject(ROUTE_BASE_URL);
 *
 * pmdCall(context => callRoute(this.http, pmdGetSave, { query: { slot } }, { context, baseUrl: this.baseUrl }), {
 *     schema: SaveShape, timeoutMs: BALANCE.x, session: this.auth,
 * });
 * ```
 *
 * This library will be published and http-contract will not (yet), so
 * nothing here imports it (`ngx-ui/no-private-imports`): a route is read by
 * its shape, {@link CallableRoute}, which every http-contract
 * `RouteDefinition` has, and the request is built here by the same rules as
 * `routeRequest` (http-contract's `src/request.ts`). Change both together;
 * each library's tests hold the same cases. Only types are imported for the
 * route slots, so nothing of the validation library is bundled.
 *
 * Response validation stays with the caller (`pmdCall`'s `schema`): the
 * response is `HttpResponse<unknown>`, the body as `HttpClient` read it.
 */
import { HttpHeaders, type HttpClient, type HttpContext, type HttpResponse } from '@angular/common/http';
import { InjectionToken } from '@angular/core';
import { defer, type Observable } from 'rxjs';
import type { z } from 'zod';

/**
 * Where the routes' paths are resolved: an absolute URL
 * (`https://api.example.com/api`) or a path on this origin (`/api`). The
 * default, `''`, keeps every request on the page's own origin, so a missing
 * provider never sends anything (a cookie included) to another host. Read it
 * where `HttpClient` is injected and pass it as `callRoute`'s `baseUrl`.
 */
export const ROUTE_BASE_URL = new InjectionToken<string>('ROUTE_BASE_URL', { providedIn: 'root', factory: () => '' });

/** A route as `callRoute` reads it: the fields of http-contract's `RouteDefinition` it needs. */
export interface CallableRoute {
    readonly operationId: string;
    readonly method: 'get' | 'post' | 'put' | 'patch' | 'delete';
    /** An OpenAPI path template: `/goals/{id}`. */
    readonly path: `/${string}`;
    readonly params?: z.ZodObject;
    readonly query?: z.ZodObject;
    /** The request headers the route declares: an `Idempotency-Key`. */
    readonly headers?: z.ZodObject;
    readonly body?: z.ZodType | CallableRouteBody;
}

/** A route's body in its long form (http-contract's `RouteBody`). */
export interface CallableRouteBody<S extends z.ZodType = z.ZodType> {
    readonly schema: S;
    readonly contentType?: string;
    readonly required?: boolean;
}

type SlotInput<K extends string, S> = S extends z.ZodType
    ? Record<string, never> extends z.input<S> ? Readonly<Partial<Record<K, z.input<S>>>> : Readonly<Record<K, z.input<S>>>
    : Readonly<Partial<Record<K, never>>>;

type BodyInput<B> = B extends CallableRouteBody<infer S>
    ? B extends { readonly required: false } ? { readonly body?: z.input<S> } : OptionalWhenUndefined<S>
    : B extends z.ZodType ? OptionalWhenUndefined<B> : { readonly body?: never };

type OptionalWhenUndefined<S extends z.ZodType> = undefined extends z.input<S> ? { readonly body?: z.input<S> } : { readonly body: z.input<S> };

/**
 * What a caller passes for route `R`, each slot's `z.input` (the wire form:
 * `intParam()` takes `'42'`): `params` when the route has a path template,
 * `query` and `headers` (each optional unless one of its parameters is
 * required: a route requiring `Idempotency-Key` cannot be called without
 * one), `body` (required unless the route's is optional). http-contract's
 * `RouteRequestInput`.
 */
export type CallRouteInput<R extends CallableRoute> = SlotInput<'params', R['params']>
    & SlotInput<'query', R['query']>
    & SlotInput<'headers', R['headers']>
    & BodyInput<R['body']>;

export interface CallRouteOptions {
    /** The request's context: `pmdCall` hands one carrying ngx-auth's `SKIP_SESSION_REFRESH`. */
    readonly context?: HttpContext;
    /** Prefixed to the route's path: `inject(ROUTE_BASE_URL)`. Defaults to `''`, this origin. */
    readonly baseUrl?: string;
}

/**
 * Calls `route` with `input` through `http`, observing the whole response
 * (`observe: 'response'`, a JSON body). Nothing is sent until it is
 * subscribed, and each subscription sends once more (a retry after a
 * session renewal). A request that cannot be built (a path parameter with no
 * value) errors the observable rather than throwing.
 *
 * The request follows http-contract's `routeRequest`: the path template
 * filled and encoded, only the query keys and request headers the route
 * declares, a body only when the route has one, sent as the route's media
 * type (written after the declared headers).
 */
export function callRoute<R extends CallableRoute>(
    http: HttpClient,
    route: R,
    input: CallRouteInput<R>,
    options: CallRouteOptions = {},
): Observable<HttpResponse<unknown>> {
    return defer(() => {
        const request = buildRequest(route, input);
        const json = request.contentType !== undefined && isJson(request.contentType);
        return http.request<unknown>(request.method, joinUrl(options.baseUrl ?? '', request.url), {
            body: json && typeof request.body === 'string' ? JSON.stringify(request.body) : request.body,
            params: request.query,
            headers: requestHeaders(request),
            context: options.context,
            observe: 'response',
            responseType: 'json',
        });
    });
}

interface BuiltRequest {
    readonly method: string;
    readonly url: string;
    readonly query: Readonly<Record<string, string | readonly string[]>>;
    readonly headers: Readonly<Record<string, string>>;
    readonly body: unknown;
    readonly contentType: string | undefined;
}

const TEMPLATE = /\{([^{}]+)\}/g;

/** http-contract's `routeRequest`, case for case. */
function buildRequest(route: CallableRoute, input: object): BuiltRequest {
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

    const query: Record<string, string | readonly string[]> = {};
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

    const declared = route.body === undefined ? undefined : '_zod' in route.body ? { contentType: undefined } : route.body;
    const body = declared === undefined ? undefined : given.body;
    return {
        method: route.method.toUpperCase(),
        url,
        query,
        headers,
        body,
        contentType: declared === undefined || body === undefined ? undefined : (declared.contentType ?? 'application/json'),
    };
}

function scalar(route: CallableRoute, name: string, value: unknown): string {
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

/**
 * The declared headers, then the body's `Content-Type`; none at all leaves
 * `HttpClient`'s defaults. The browser writes a multipart type itself, with
 * its boundary.
 */
function requestHeaders(request: BuiltRequest): HttpHeaders | undefined {
    const headers: Record<string, string> = { ...request.headers };
    if (request.contentType !== undefined && !request.contentType.startsWith('multipart/')) headers['Content-Type'] = request.contentType;
    return Object.keys(headers).length === 0 ? undefined : new HttpHeaders(headers);
}

/** `application/json`, or a `+json` type (`application/problem+json`), parameters aside. */
function isJson(contentType: string): boolean {
    const type = contentType.split(';')[0].trim().toLowerCase();
    return type === 'application/json' || type.endsWith('+json');
}

function joinUrl(baseUrl: string, path: string): string {
    return `${baseUrl.replace(/\/+$/, '')}${path}`;
}
