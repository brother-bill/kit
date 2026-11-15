import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { z } from 'zod';
import { defineRoute, requirementsOf, routeBody, type RouteInput, type RouteResult } from '../src/route';
import { requires, securitySchemes } from './fixtures';

/** Compiles only when A and B are the same type. */
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const same = <A, B>(proof: Equal<A, B>): Equal<A, B> => proof;

const Created = z.strictObject({ id: z.int(), at: z.iso.datetime() });
const createThing = defineRoute({
    operationId: 'createThing',
    method: 'post',
    path: '/things/{group}',
    tags: ['Things'],
    summary: 'Create a thing',
    params: z.object({ group: z.string() }),
    query: z.object({ dry: z.stringbool().default(false) }),
    body: z.strictObject({ name: z.string(), size: z.int().default(1) }),
    responses: {
        201: { description: 'made', body: Created },
        400: { description: 'bad', body: z.strictObject({ message: z.string() }) },
    },
});

void describe('defineRoute', () => {
    void test('returns the definition it was given', () => {
        const definition = { operationId: 'x', method: 'get', path: '/x', tags: [], summary: 's', responses: { 204: { description: 'none' } } } as const;
        assert.equal(defineRoute(definition), definition);
    });

    void test('keeps the schemas\' own types for a handler and a client', () => {
        // Type-level: these lines fail `tsc -p tsconfig.spec.json` when the types drift.
        same<RouteInput<typeof createThing>['params'], { group: string }>(true);
        same<RouteInput<typeof createThing>['query'], { dry: boolean }>(true);
        same<RouteInput<typeof createThing>['body'], { name: string; size: number }>(true);
        same<z.input<typeof createThing.body>, { name: string; size?: number | undefined }>(true);
        same<RouteResult<typeof createThing>, { id: number; at: string }>(true);
        same<RouteResult<typeof createThing, 400>, { message: string }>(true);
        same<RouteInput<ReturnType<typeof defineRoute<{ operationId: 'n'; method: 'get'; path: '/n'; tags: []; summary: 's'; responses: { 204: { description: 'd' } } }>>>['body'], undefined>(true);
        assert.equal(createThing.responses[201].body, Created);
    });
});

void describe('routeBody', () => {
    void test('is the long form of either spelling, or nothing', () => {
        const schema = z.string();
        const base = { operationId: 'x', method: 'post', path: '/x', tags: [], summary: 's', responses: { 204: { description: 'none' } } } as const;
        assert.deepEqual(routeBody(defineRoute({ ...base, body: schema })), { schema });
        assert.deepEqual(routeBody(defineRoute({ ...base, body: { schema, contentType: 'text/plain' } })), { schema, contentType: 'text/plain' });
        assert.equal(routeBody(defineRoute(base)), undefined);
    });
});

void describe('requirementsOf', () => {
    void test('gives one requirement per scheme named, with no scopes', () => {
        assert.deepEqual(requires('cookieAuth'), [{ cookieAuth: [] }]);
        assert.deepEqual(requires('bearerAuth', 'cookieAuth'), [{ bearerAuth: [] }, { cookieAuth: [] }]);
        assert.deepEqual(requires(), []);
    });

    void test('accepts only the schemes it was given, when it compiles', () => {
        const only = requirementsOf({ token: securitySchemes.bearerAuth });
        assert.deepEqual(only('token'), [{ token: [] }]);
        // @ts-expect-error: not one of the schemes
        only('cookieAuth');
    });
});
