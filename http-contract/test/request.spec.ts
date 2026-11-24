import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { z } from 'zod';
import { boolParam, intParam } from '../src/params';
import { routeRequest, type RouteRequestInput } from '../src/request';
import { defineRoute } from '../src/route';
import { ok } from './fixtures';

/** Compiles only when A and B are the same type. */
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const same = <A, B>(proof: Equal<A, B>): Equal<A, B> => proof;

const base = { tags: ['T'], summary: 's', responses: ok } as const;

const getThing = defineRoute({
    ...base,
    operationId: 'getThing',
    method: 'get',
    path: '/groups/{group}/things/{id}',
    params: z.object({ group: z.string(), id: intParam() }),
    query: z.object({ include: boolParam().default(true), tag: z.array(z.string()).optional(), page: intParam().optional() }),
});

const createThing = defineRoute({
    ...base,
    operationId: 'createThing',
    method: 'post',
    path: '/things',
    query: z.object({ dry: z.enum(['true', 'false']) }),
    body: z.strictObject({ name: z.string(), size: z.int().default(1) }),
});

const patchThing = defineRoute({
    ...base,
    operationId: 'patchThing',
    method: 'patch',
    path: '/things/{id}',
    params: z.object({ id: intParam() }),
    body: { schema: z.string(), contentType: 'text/plain', required: false },
});

const listThings = defineRoute({ ...base, operationId: 'listThings', method: 'get', path: '/things' });

/** A write requiring `Idempotency-Key`, as pmd-contracts' `idempotencyKeyHeader()` declares it. */
const buyThing = defineRoute({
    ...base,
    operationId: 'buyThing',
    method: 'post',
    path: '/things/{id}/buy',
    params: z.object({ id: intParam() }),
    headers: z.object({ 'Idempotency-Key': z.guid(), 'X-Trace': z.string().optional() }),
    body: z.strictObject({ count: z.int() }),
});

/** A route whose only header is optional. */
const traceThings = defineRoute({ ...base, operationId: 'traceThings', method: 'get', path: '/things/trace', headers: z.object({ 'X-Trace': intParam().optional() }) });

const KEY = '1b4e28ba-2fa1-11d2-883f-0016d3cca427'; // gitleaks:allow (a fixed test uuid, not a secret)

void describe('RouteRequestInput', () => {
    void test('is each slot\'s z.input, required only where the route requires it', () => {
        // Type-level: these lines fail `tsc -p tsconfig.spec.json` when the types drift.
        same<RouteRequestInput<typeof getThing>['params'], { group: string; id: string }>(true);
        same<RouteRequestInput<typeof getThing>['query'], { include?: string | undefined; tag?: string[] | undefined; page?: string | undefined } | undefined>(true);
        same<RouteRequestInput<typeof createThing>['query'], { dry: 'true' | 'false' }>(true);
        same<RouteRequestInput<typeof createThing>['body'], { name: string; size?: number | undefined }>(true);
        same<RouteRequestInput<typeof patchThing>['body'], string | undefined>(true);
        same<RouteRequestInput<typeof buyThing>['headers'], { 'Idempotency-Key': string; 'X-Trace'?: string | undefined }>(true);
        same<RouteRequestInput<typeof traceThings>['headers'], { 'X-Trace'?: string | undefined } | undefined>(true);
        same<RouteRequestInput<typeof listThings>,
            { readonly params?: never } & { readonly query?: never } & { readonly headers?: never } & { readonly body?: never }>(true);

        // Compiled, never run: the refused calls would throw.
        const calls = () => {
            routeRequest(getThing, { params: { group: 'g', id: '1' } });
            routeRequest(patchThing, { params: { id: '1' } });
            routeRequest(listThings, {});
            routeRequest(buyThing, { params: { id: '1' }, headers: { 'Idempotency-Key': KEY }, body: { count: 1 } });
            routeRequest(traceThings, {});
            // @ts-expect-error: a path parameter is required
            routeRequest(getThing, {});
            // @ts-expect-error: the body is required
            routeRequest(createThing, { query: { dry: 'true' } });
            // @ts-expect-error: a required query parameter makes the query required
            routeRequest(createThing, { body: { name: 'n' } });
            // @ts-expect-error: the route has no body
            routeRequest(listThings, { body: {} });
            // @ts-expect-error: the wire form of intParam() is a string
            routeRequest(patchThing, { params: { id: 1 } });
            // @ts-expect-error: the route requires Idempotency-Key
            routeRequest(buyThing, { params: { id: '1' }, body: { count: 1 } });
            // @ts-expect-error: the route requires Idempotency-Key, whatever else the headers carry
            routeRequest(buyThing, { params: { id: '1' }, headers: { 'X-Trace': 't' }, body: { count: 1 } });
            // @ts-expect-error: the route declares no headers
            routeRequest(listThings, { headers: { 'Idempotency-Key': KEY } });
        };
        assert.equal(typeof calls, 'function');
    });
});

void describe('routeRequest', () => {
    void test('substitutes and encodes the path template', () => {
        const request = routeRequest(getThing, { params: { group: 'a b/c?d#e', id: '42' } });
        assert.equal(request.url, '/groups/a%20b%2Fc%3Fd%23e/things/42');
        assert.equal(request.method, 'GET');
    });

    void test('refuses a path parameter with no value', () => {
        for (const group of [undefined, null, '']) {
            assert.throws(() => routeRequest(getThing, { params: { group, id: '1' } as never }),
                { message: 'getThing: path parameter group has no value' });
        }
    });

    void test('sends only the query keys the route declares, in its order', () => {
        const request = routeRequest(getThing, {
            params: { group: 'g', id: '1' },
            query: { page: '2', include: 'false', stray: 'x' } as never,
        });
        assert.deepEqual(request.query, { include: 'false', page: '2' });
        assert.deepEqual(Object.keys(request.query), ['include', 'page']);
    });

    void test('leaves out an absent or null query value, and repeats an array\'s key', () => {
        assert.deepEqual(routeRequest(getThing, { params: { group: 'g', id: '1' } }).query, {});
        assert.deepEqual(routeRequest(getThing, { params: { group: 'g', id: '1' }, query: { page: null } as never }).query, {});
        assert.deepEqual(routeRequest(getThing, { params: { group: 'g', id: '1' }, query: { tag: ['a', 'b'] } }).query, { tag: ['a', 'b'] });
        assert.deepEqual(routeRequest(getThing, { params: { group: 'g', id: '1' }, query: { tag: [] } }).query, {});
    });

    void test('writes a looser number or boolean in its wire form, and refuses an object', () => {
        const request = routeRequest(getThing, { params: { group: 'g', id: 7 }, query: { include: false, page: 3 } } as never);
        assert.equal(request.url, '/groups/g/things/7');
        assert.deepEqual(request.query, { include: 'false', page: '3' });
        assert.throws(() => routeRequest(getThing, { params: { group: 'g', id: '1' }, query: { page: { n: 1 } } } as never),
            { message: 'getThing: parameter page is a object, not a string, number or boolean' });
    });

    void test('sends the body as given, with the route\'s media type', () => {
        const body = { name: 'n' };
        const request = routeRequest(createThing, { query: { dry: 'true' }, body });
        assert.deepEqual(request, { method: 'POST', url: '/things', query: { dry: 'true' }, headers: {}, body, contentType: 'application/json' });
        assert.equal(request.body, body);
        assert.deepEqual(routeRequest(patchThing, { params: { id: '1' }, body: 'text' }),
            { method: 'PATCH', url: '/things/1', query: {}, headers: {}, body: 'text', contentType: 'text/plain' });
    });

    void test('sends no body when the route has none, or an optional one was not given', () => {
        assert.deepEqual(routeRequest(listThings, { body: { ignored: true } } as never),
            { method: 'GET', url: '/things', query: {}, headers: {}, body: undefined, contentType: undefined });
        const patch = routeRequest(patchThing, { params: { id: '1' } });
        assert.equal(patch.body, undefined);
        assert.equal(patch.contentType, undefined);
    });

    void test('sends the headers a route requires, by its names', () => {
        const request = routeRequest(buyThing, { params: { id: '7' }, headers: { 'Idempotency-Key': KEY }, body: { count: 2 } });
        assert.deepEqual(request, {
            method: 'POST', url: '/things/7/buy', query: {}, headers: { 'Idempotency-Key': KEY }, body: { count: 2 }, contentType: 'application/json',
        });
    });

    void test('sends only the header keys the route declares, in its order, leaving out an absent or null one', () => {
        const request = routeRequest(buyThing, {
            params: { id: '7' },
            headers: { 'X-Trace': 't', stray: 'x', 'Idempotency-Key': KEY } as never,
            body: { count: 1 },
        });
        assert.deepEqual(request.headers, { 'Idempotency-Key': KEY, 'X-Trace': 't' });
        assert.deepEqual(Object.keys(request.headers), ['Idempotency-Key', 'X-Trace']);
        assert.deepEqual(routeRequest(traceThings, {}).headers, {});
        assert.deepEqual(routeRequest(traceThings, { headers: { 'X-Trace': null } } as never).headers, {});
        assert.deepEqual(routeRequest(traceThings, { headers: { 'X-Trace': 3 } } as never).headers, { 'X-Trace': '3' });
    });

    void test('leaves a route without headers unchanged, and refuses a header with more than one value', () => {
        assert.deepEqual(routeRequest(listThings, { headers: { 'Idempotency-Key': KEY } } as never).headers, {});
        assert.throws(() => routeRequest(traceThings, { headers: { 'X-Trace': ['1', '2'] } } as never),
            { message: 'traceThings: parameter X-Trace is a object, not a string, number or boolean' });
    });
});
