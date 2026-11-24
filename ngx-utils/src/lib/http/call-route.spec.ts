import { HttpClient, HttpContext, HttpContextToken, HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import type { HttpResponse } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, expectTypeOf, it } from 'vitest';
import { z } from 'zod';
import { callRoute, ROUTE_BASE_URL } from './call-route';
import type { CallableRoute, CallRouteInput } from './call-route';

// Routes as http-contract's `defineRoute` returns them (plain `as const`
// objects: this library may not import it). An integer parameter is
// http-contract's `intParam()`: its wire form is a string.
const intParam = () => z.codec(z.string().regex(/^-?\d+$/), z.int(), { decode: Number, encode: String });
const ok = { 200: { description: 'ok' } } as const;

const getThing = {
    operationId: 'getThing',
    method: 'get',
    path: '/groups/{group}/things/{id}',
    tags: ['T'],
    summary: 's',
    params: z.object({ group: z.string(), id: intParam() }),
    query: z.object({ include: z.enum(['true', 'false']).default('true'), tag: z.array(z.string()).optional(), page: intParam().optional() }),
    responses: ok,
} as const;

const createThing = {
    operationId: 'createThing',
    method: 'post',
    path: '/things',
    tags: ['T'],
    summary: 's',
    query: z.object({ dry: z.enum(['true', 'false']) }),
    body: z.strictObject({ name: z.string(), size: z.int().default(1) }),
    responses: ok,
} as const;

const patchThing = {
    operationId: 'patchThing',
    method: 'patch',
    path: '/things/{id}',
    tags: ['T'],
    summary: 's',
    params: z.object({ id: intParam() }),
    body: { schema: z.string(), contentType: 'text/plain', required: false },
    responses: ok,
} as const;

const putNote = {
    operationId: 'putNote',
    method: 'put',
    path: '/note',
    tags: ['T'],
    summary: 's',
    body: z.string(),
    responses: ok,
} as const;

const listThings = { operationId: 'listThings', method: 'get', path: '/things', tags: ['T'], summary: 's', responses: ok } as const;

/** A write requiring `Idempotency-Key`, as pmd-contracts' `idempotencyKeyHeader()` declares it. */
const buyThing = {
    operationId: 'buyThing',
    method: 'post',
    path: '/things/{id}/buy',
    tags: ['T'],
    summary: 's',
    params: z.object({ id: intParam() }),
    headers: z.object({ 'Idempotency-Key': z.guid(), 'X-Trace': z.string().optional() }),
    body: z.strictObject({ count: z.int() }),
    responses: ok,
} as const;

/** A route whose only header is optional. */
const traceThings = {
    operationId: 'traceThings',
    method: 'get',
    path: '/things/trace',
    tags: ['T'],
    summary: 's',
    headers: z.object({ 'X-Trace': intParam().optional() }),
    responses: ok,
} as const;

const KEY = '1b4e28ba-2fa1-11d2-883f-0016d3cca427'; // gitleaks:allow (a fixed test uuid, not a secret)

const MARK = new HttpContextToken(() => false);

describe('CallRouteInput', () => {
    it('is each slot\'s z.input, required only where the route requires it', () => {
        expectTypeOf(getThing).toExtend<CallableRoute>();
        expectTypeOf<CallRouteInput<typeof getThing>['params']>().toEqualTypeOf<{ group: string; id: string }>();
        expectTypeOf<CallRouteInput<typeof createThing>['query']>().toEqualTypeOf<{ dry: 'true' | 'false' }>();
        expectTypeOf<CallRouteInput<typeof createThing>['body']>().toEqualTypeOf<{ name: string; size?: number | undefined }>();
        expectTypeOf<CallRouteInput<typeof patchThing>['body']>().toEqualTypeOf<string | undefined>();
        expectTypeOf(buyThing).toExtend<CallableRoute>();
        expectTypeOf<CallRouteInput<typeof buyThing>['headers']>().toEqualTypeOf<{ 'Idempotency-Key': string; 'X-Trace'?: string | undefined }>();
        expectTypeOf<CallRouteInput<typeof traceThings>['headers']>().toEqualTypeOf<{ 'X-Trace'?: string | undefined } | undefined>();
        expectTypeOf<CallRouteInput<typeof listThings>['headers']>().toEqualTypeOf<undefined>();

        // Compiled, never run: the refused calls would send requests.
        const calls = (http: HttpClient): Observable<HttpResponse<unknown>>[] => [
            callRoute(http, getThing, { params: { group: 'g', id: '1' } }),
            callRoute(http, listThings, {}),
            callRoute(http, buyThing, { params: { id: '1' }, headers: { 'Idempotency-Key': KEY }, body: { count: 1 } }),
            callRoute(http, traceThings, {}),
            // @ts-expect-error: a path parameter is required
            callRoute(http, getThing, {}),
            // @ts-expect-error: the body is required
            callRoute(http, createThing, { query: { dry: 'true' } }),
            // @ts-expect-error: the route has no body
            callRoute(http, listThings, { body: {} }),
            // @ts-expect-error: the wire form of intParam() is a string
            callRoute(http, patchThing, { params: { id: 1 } }),
            // @ts-expect-error: the route requires Idempotency-Key
            callRoute(http, buyThing, { params: { id: '1' }, body: { count: 1 } }),
            // @ts-expect-error: the route requires Idempotency-Key, whatever else the headers carry
            callRoute(http, buyThing, { params: { id: '1' }, headers: { 'X-Trace': 't' }, body: { count: 1 } }),
            // @ts-expect-error: the route declares no headers
            callRoute(http, listThings, { headers: { 'Idempotency-Key': KEY } }),
        ];
        expect(typeof calls).toBe('function');
    });
});

describe('callRoute', () => {
    let http: HttpClient;
    let backend: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
        http = TestBed.inject(HttpClient);
        backend = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
        backend.verify();
        TestBed.resetTestingModule();
    });

    it('sends nothing until subscribed, then observes the whole response', () => {
        const call = callRoute(http, getThing, { params: { group: 'a b/c', id: '42' }, query: { page: '2', tag: ['x', 'y'] } });
        backend.expectNone(() => true);

        const responses: HttpResponse<unknown>[] = [];
        call.subscribe(response => responses.push(response));
        const request = backend.expectOne(req => req.url === '/groups/a%20b%2Fc/things/42');
        expect(request.request.method).toBe('GET');
        expect(request.request.urlWithParams).toBe('/groups/a%20b%2Fc/things/42?tag=x&tag=y&page=2');
        expect(request.request.body).toBeNull();
        expect(request.request.responseType).toBe('json');
        request.flush({ ok: true }, { headers: { 'Retry-After': '5' } });

        expect(responses).toHaveLength(1);
        expect(responses[0].status).toBe(200);
        expect(responses[0].body).toEqual({ ok: true });
        expect(responses[0].headers.get('Retry-After')).toBe('5');
    });

    it('sends only the query keys the route declares', () => {
        callRoute(http, getThing, { params: { group: 'g', id: '1' }, query: { include: 'false', stray: 'x' } as never }).subscribe();
        expect(backend.expectOne(() => true).request.urlWithParams).toBe('/groups/g/things/1?include=false');
    });

    it('sends the headers a route requires, beside the body\'s Content-Type', () => {
        callRoute(http, buyThing, { params: { id: '7' }, headers: { 'Idempotency-Key': KEY }, body: { count: 2 } }).subscribe();
        const request = backend.expectOne('/things/7/buy').request;
        expect(request.method).toBe('POST');
        expect(request.headers.get('Idempotency-Key')).toBe(KEY);
        expect(request.headers.get('Content-Type')).toBe('application/json');
        expect(request.headers.keys()).toEqual(['Idempotency-Key', 'Content-Type']);
        expect(request.body).toEqual({ count: 2 });
    });

    it('sends only the header keys the route declares, leaving out an absent or null one', () => {
        callRoute(http, buyThing, {
            params: { id: '7' },
            headers: { 'X-Trace': 't', stray: 'x', 'Idempotency-Key': KEY } as never,
            body: { count: 1 },
        }).subscribe();
        expect(backend.expectOne('/things/7/buy').request.headers.keys()).toEqual(['Idempotency-Key', 'X-Trace', 'Content-Type']);

        callRoute(http, traceThings, {}).subscribe();
        expect(backend.expectOne('/things/trace').request.headers.keys()).toEqual([]);
        callRoute(http, traceThings, { headers: { 'X-Trace': null } } as never).subscribe();
        expect(backend.expectOne('/things/trace').request.headers.keys()).toEqual([]);
        callRoute(http, traceThings, { headers: { 'X-Trace': 3 } } as never).subscribe();
        expect(backend.expectOne('/things/trace').request.headers.get('X-Trace')).toBe('3');
    });

    it('leaves a route without headers unchanged', () => {
        callRoute(http, listThings, { headers: { 'Idempotency-Key': KEY } } as never).subscribe();
        expect(backend.expectOne('/things').request.headers.keys()).toEqual([]);
    });

    it('prefixes the base URL, and the token\'s default keeps the request on this origin', () => {
        expect(TestBed.inject(ROUTE_BASE_URL)).toBe('');
        callRoute(http, listThings, {}, { baseUrl: TestBed.inject(ROUTE_BASE_URL) }).subscribe();
        backend.expectOne('/things').flush(null);
        callRoute(http, listThings, {}, { baseUrl: 'https://api.example.com/api/' }).subscribe();
        backend.expectOne('https://api.example.com/api/things').flush(null);
    });

    it('sends a body only when the route has one, as the route\'s media type', () => {
        const body = { name: 'n' };
        callRoute(http, createThing, { query: { dry: 'true' }, body }).subscribe();
        const create = backend.expectOne(() => true).request;
        expect(create.method).toBe('POST');
        expect(create.urlWithParams).toBe('/things?dry=true');
        expect(create.body).toBe(body);
        expect(create.headers.get('Content-Type')).toBe('application/json');

        callRoute(http, patchThing, { params: { id: '1' }, body: 'text' }).subscribe();
        const patch = backend.expectOne('/things/1').request;
        expect(patch.method).toBe('PATCH');
        expect(patch.body).toBe('text');
        expect(patch.headers.get('Content-Type')).toBe('text/plain');

        callRoute(http, patchThing, { params: { id: '1' } }).subscribe();
        const empty = backend.expectOne('/things/1').request;
        expect(empty.body).toBeNull();
        expect(empty.headers.has('Content-Type')).toBe(false);

        callRoute(http, listThings, { body: { ignored: true } } as never).subscribe();
        expect(backend.expectOne('/things').request.body).toBeNull();
    });

    it('writes a JSON string body as JSON', () => {
        callRoute(http, putNote, { body: 'hello' }).subscribe();
        const request = backend.expectOne('/note').request;
        expect(request.body).toBe('"hello"');
        expect(request.headers.get('Content-Type')).toBe('application/json');
    });

    it('carries the context it is given', () => {
        callRoute(http, listThings, {}, { context: new HttpContext().set(MARK, true) }).subscribe();
        expect(backend.expectOne('/things').request.context.get(MARK)).toBe(true);
    });

    it('sends again on each subscription, for a retry', () => {
        const call = callRoute(http, listThings, {});
        call.subscribe();
        backend.expectOne('/things').flush(null);
        call.subscribe();
        backend.expectOne('/things').flush(null);
    });

    it('errors, without sending, when a path parameter has no value', () => {
        const errors: unknown[] = [];
        callRoute(http, getThing, { params: { group: '', id: '1' } }).subscribe({ error: (error: unknown) => errors.push(error) });
        expect(errors).toHaveLength(1);
        expect((errors[0] as Error).message).toBe('getThing: path parameter group has no value');
        backend.expectNone(() => true);
    });

    it('reports an error status as HttpClient does', () => {
        const errors: unknown[] = [];
        callRoute(http, listThings, {}).subscribe({ error: (error: unknown) => errors.push(error) });
        backend.expectOne('/things').flush({ message: 'no' }, { status: 401, statusText: 'Unauthorized' });
        expect(errors[0]).toBeInstanceOf(HttpErrorResponse);
        expect((errors[0] as HttpErrorResponse).status).toBe(401);
        expect((errors[0] as HttpErrorResponse).error).toEqual({ message: 'no' });
    });
});
