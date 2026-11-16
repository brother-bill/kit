import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { z } from 'zod';
import { buildOpenApiDocument, componentUri, type JsonSchema } from '../src/document';
import { defineRoute } from '../src/route';
import { build, requires, route, securitySchemes } from './fixtures';

void describe('the document', () => {
    void test('is complete on its own: info, servers, tags, schemes and the global security', () => {
        const built = build([route({})]);
        assert.equal(built.openapi, '3.1.0');
        assert.deepEqual(built.info, { title: 'Fixture API', version: '1.0.0' });
        assert.deepEqual(built.servers, [{ url: '/api' }]);
        assert.deepEqual(built.tags, [{ name: 'T' }]);
        assert.deepEqual(built.components.securitySchemes, securitySchemes);
        assert.deepEqual(built.security, [{ bearerAuth: [] }]);
        assert.deepEqual(Object.keys(built.paths), ['/x']);
        const operation = built.paths['/x']?.get;
        assert.ok(operation);
        assert.equal(operation.operationId, 'op');
        assert.equal(operation.security, undefined, 'no route security: the global one applies');
    });

    void test('does not share its arrays with the options it was built from', () => {
        const servers = [{ url: '/api' }];
        const security = requires('bearerAuth');
        const built = build([route({})], { servers, security });
        built.servers.push({ url: '/other' });
        (built.security[0] as Record<string, string[]>)['extra'] = [];
        assert.deepEqual(servers, [{ url: '/api' }]);
        assert.deepEqual(security, [{ bearerAuth: [] }]);
    });

    void test('carries summary, description, deprecated and the route security', () => {
        const operation = build([route({ description: 'long', deprecated: true, security: requires('cookieAuth') })]).paths['/x']?.get;
        assert.equal(operation?.summary, 's');
        assert.equal(operation.description, 'long');
        assert.equal(operation.deprecated, true);
        assert.deepEqual(operation.security, [{ cookieAuth: [] }]);
    });

    void test('writes a route\'s x- extensions onto its operation, and a scheme\'s onto the scheme', () => {
        const vectors = [{ name: 'v', inputs: { body: '{}' }, expected: { signature: 'ab' } }];
        const schemes = { ...securitySchemes, signed: { type: 'apiKey', in: 'header', name: 'X-Sig', 'x-test-vectors': vectors } } as const;
        const built = build([route({ extensions: { 'x-test-vectors': vectors } })], { securitySchemes: schemes });
        assert.deepEqual(built.paths['/x']?.get?.['x-test-vectors'], vectors);
        assert.deepEqual(built.components.securitySchemes['signed']['x-test-vectors'], vectors);
        assert.equal(build([route({})]).paths['/x']?.get?.['x-test-vectors'], undefined);
    });

    void test('may declare no security at all', () => {
        const built = build([route({ security: [] })], { securitySchemes: {}, security: [] });
        assert.deepEqual(built.components.securitySchemes, {});
        assert.deepEqual(built.security, []);
        assert.deepEqual(built.paths['/x']?.get?.security, []);
    });
});

void describe('refusals', () => {
    void test('a tag, a security scheme or a path parameter the route does not match', () => {
        assert.throws(() => build([route({ tags: ['Nope'] })]), /tag Nope/);
        assert.throws(() => build([route({ security: [{ nope: [] }] })]), /security scheme nope/);
        assert.throws(() => build([route({})], { security: [{ nope: [] }] }), /the global security names security scheme nope/);
        assert.throws(() => build([route({ path: '/x/{id}' })]), /params declares none/);
        assert.throws(() => build([route({ path: '/x/{id}', params: z.object({ other: z.string() }) })]), /\{id\} but params declares other/);
        assert.throws(() => build([route({ path: '/x/{id}', params: z.object({ id: z.string().optional() }) })]), /path parameter id must be required/);
    });

    void test('an extension key that does not start with x-, on a route or a scheme', () => {
        assert.throws(() => build([route({ extensions: { responses: {} } })]), /extension responses does not start with x-/);
        assert.throws(
            () => build([route({})], { securitySchemes: { ...securitySchemes, odd: { type: 'http', scheme: 'bearer', vectors: [] } as never } }),
            /security scheme odd: vectors is neither a field nor an x- extension/,
        );
    });

    void test('a duplicate operationId, a duplicate method and path, and a route with no response', () => {
        assert.throws(() => build([route({}), route({ path: '/y' })]), /operationId op is declared twice/);
        assert.throws(() => build([route({}), route({ operationId: 'other' })]), /GET \/x is declared twice/);
        assert.throws(() => build([route({ responses: {} })]), /op declares no response/);
    });

    void test('name the document they refuse', () => {
        assert.throws(() => build([route({ tags: ['Nope'] })]), { message: /^http document "Fixture API": op has tag Nope/ });
    });

    void test('a component that converts differently as a request and as a response', () => {
        const Paging = z.strictObject({ limit: z.int().default(20) }).meta({ id: 'SpecPagingBothSides' });
        assert.throws(
            () => build([route({ method: 'post', body: Paging, responses: { 200: { description: 'ok', body: Paging } } })]),
            /SpecPagingBothSides converts differently/,
        );
    });

    void test('an inline route schema reused inside a component', () => {
        const inline = z.strictObject({ a: z.string() });
        const Wrapper = z.strictObject({ inner: inline }).meta({ id: 'SpecWrapper' });
        assert.throws(
            () => build([route({ method: 'post', body: inline }), route({ operationId: 'other', method: 'post', path: '/y', body: Wrapper })]),
            /reused inside another schema/,
        );
    });

    void test('two schemas sharing an id, as roots or reached, which zod lets a second schema take', () => {
        const first = z.strictObject({ a: z.string() }).meta({ id: 'SpecTwice' });
        const second = z.strictObject({ b: z.string() }).meta({ id: 'SpecTwice' });
        const responses = (body: z.ZodType) => ({ 200: { description: 'ok', body } });
        assert.throws(
            () => build([route({ responses: responses(first) }), route({ operationId: 'other', path: '/y', responses: responses(second) })]),
            /component id SpecTwice names two different schemas/,
        );
        // Both reached from properties: zod's conversion finds this one, said as the builder's.
        assert.throws(
            () => build([route({ responses: responses(z.strictObject({ a: first, b: second })) })]),
            /http document "Fixture API": component id SpecTwice names two different schemas/,
        );
        // `first` alone, reached from a property, while the global index names `second`.
        assert.throws(() => build([route({ responses: responses(z.strictObject({ nested: first })) })]), /component id SpecTwice names two different schemas/);
    });
});

void describe('components', () => {
    void test('every component a route reaches, by id, and nothing else', () => {
        const Leaf = z.enum(['a']).meta({ id: 'SpecLeaf' });
        const Branch = z.strictObject({ leaf: Leaf }).meta({ id: 'SpecBranch' });
        z.strictObject({ unused: z.string() }).meta({ id: 'SpecUnreached' });
        const built = build([route({ responses: { 200: { description: 'ok', body: z.strictObject({ branch: Branch }) } } })]);
        assert.deepEqual(Object.keys(built.components.schemas), ['SpecBranch', 'SpecLeaf']);
        assert.deepEqual(built.components.schemas['SpecBranch'], {
            type: 'object',
            properties: { leaf: { $ref: componentUri('SpecLeaf') } },
            required: ['leaf'],
            additionalProperties: false,
        });
    });

    void test('a body or response that is a component is a $ref to it', () => {
        const Thing = z.strictObject({ id: z.string() }).meta({ id: 'SpecThing' });
        const operation = build([route({ method: 'post', body: Thing, responses: { 201: { description: 'made', body: Thing } } })]).paths['/x']?.post;
        assert.deepEqual(operation?.requestBody, { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/SpecThing' } } } });
        assert.deepEqual(operation.responses['201'], { description: 'made', content: { 'application/json': { schema: { $ref: '#/components/schemas/SpecThing' } } } });
    });

    void test('a default makes a request field optional and a response field required', () => {
        const Sent = z.strictObject({ limit: z.int().default(20) }).meta({ id: 'SpecPagingSent' });
        const Got = z.strictObject({ limit: z.int().default(20) }).meta({ id: 'SpecPagingGot' });
        const built = build([route({ method: 'post', body: Sent, responses: { 200: { description: 'ok', body: Got } } })]);
        assert.equal(built.components.schemas['SpecPagingSent']?.['required'], undefined);
        assert.deepEqual(built.components.schemas['SpecPagingGot']?.['required'], ['limit']);
        assert.equal((built.components.schemas['SpecPagingSent']?.['properties'] as Record<string, JsonSchema>)['limit']['default'], 20);
    });

    void test('a recursive component refers to itself', () => {
        const Node: z.ZodType = z.strictObject({ children: z.array(z.lazy(() => Node)) }).meta({ id: 'SpecNode' });
        const built = build([route({ responses: { 200: { description: 'ok', body: Node } } })]);
        assert.deepEqual(built.components.schemas['SpecNode']?.['properties'], { children: { type: 'array', items: { $ref: componentUri('SpecNode') } } });
    });
});

void describe('request bodies', () => {
    void test('required unless the schema accepts undefined, or as the long form says', () => {
        const body = z.strictObject({ a: z.string() });
        const required = (built: ReturnType<typeof build>) => built.paths['/x']?.post?.requestBody?.required;
        assert.equal(required(build([route({ method: 'post', body })])), true);
        assert.equal(required(build([route({ method: 'post', body: body.optional() })])), false);
        assert.equal(required(build([route({ method: 'post', body: { schema: body, required: false } })])), false);
    });

    void test('the long form sets the media type and description', () => {
        const built = build([route({ method: 'post', body: { schema: z.string(), contentType: 'text/plain', description: 'raw text' } })]);
        assert.deepEqual(built.paths['/x']?.post?.requestBody, { description: 'raw text', required: true, content: { 'text/plain': { schema: { type: 'string' } } } });
    });
});

void describe('the spec\'s spellings (the overrides)', () => {
    void test('says each hard case the way the spec does', () => {
        const Ref = z.enum(['x']).meta({ id: 'SpecNullableRef' });
        const A = z.strictObject({ k: z.enum(['a']) }).meta({ id: 'SpecBranchA' });
        const B = z.strictObject({ k: z.enum(['b']) }).meta({ id: 'SpecBranchB' });
        const body = z.strictObject({
            text: z.string().max(40).nullable().meta({ description: 'd' }),
            list: z.array(z.string()).nullable(),
            ref: Ref.nullable(),
            at: z.iso.datetime({ offset: true }),
            mail: z.email(),
            labels: z.record(z.string(), z.string()),
            free: z.record(z.string(), z.unknown()),
            flag: z.literal(true),
            count: z.int().min(0),
            either: z.discriminatedUnion('k', [A, B]),
        });
        const properties = build([route({ responses: { 200: { description: 'ok', body } } })]).paths['/x']?.get?.responses['200']?.content?.['application/json']
            ?.schema['properties'] as Record<string, JsonSchema>;
        assert.deepEqual(properties['text'], { type: ['string', 'null'], maxLength: 40, description: 'd' });
        assert.deepEqual(properties['list'], { type: ['array', 'null'], items: { type: 'string' } });
        assert.deepEqual(properties['ref'], { oneOf: [{ $ref: '#/components/schemas/SpecNullableRef' }, { type: 'null' }] });
        assert.deepEqual(properties['at'], { type: 'string', format: 'date-time' });
        assert.deepEqual(properties['mail'], { type: 'string', format: 'email' });
        assert.deepEqual(properties['labels'], { type: 'object', additionalProperties: { type: 'string' } });
        assert.deepEqual(properties['free'], { type: 'object', additionalProperties: true });
        assert.deepEqual(properties['flag'], { type: 'boolean', const: true });
        assert.deepEqual(properties['count'], { type: 'integer', minimum: 0, maximum: Number.MAX_SAFE_INTEGER });
        assert.deepEqual(properties['either'], { oneOf: [{ $ref: '#/components/schemas/SpecBranchA' }, { $ref: '#/components/schemas/SpecBranchB' }] });
    });

    void test('drops $schema and $id from each component', () => {
        const Thing = z.strictObject({ id: z.string() }).meta({ id: 'SpecPlain' });
        const component = build([route({ responses: { 200: { description: 'ok', body: Thing } } })]).components.schemas['SpecPlain'];
        assert.ok(component !== undefined);
        assert.equal('$schema' in component, false);
        assert.equal('$id' in component, false);
    });
});

void describe('parameters', () => {
    void test('one per property, with its location, required flag and lifted description', () => {
        const operation = build([route({
            path: '/x/{id}',
            params: z.object({ id: z.string() }),
            query: z.object({ q: z.string().meta({ description: 'search' }).optional(), old: z.string().meta({ deprecated: true }) }),
            headers: z.object({ 'Last-Event-ID': z.string().optional() }),
        })]).paths['/x/{id}']?.get;
        assert.deepEqual(operation?.parameters, [
            { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
            { name: 'q', in: 'query', required: false, description: 'search', schema: { type: 'string' } },
            { name: 'old', in: 'query', required: true, deprecated: true, schema: { type: 'string' } },
            { name: 'Last-Event-ID', in: 'header', required: false, schema: { type: 'string' } },
        ]);
    });

    void test('none at all is no `parameters` key', () => {
        assert.equal('parameters' in (build([route({})]).paths['/x']?.get ?? {}), false);
    });
});

void describe('responses', () => {
    void test('an SSE response, a response with no body and a public route', () => {
        const built = build([route({
            security: [],
            responses: {
                200: { description: 'events', body: z.string(), contentType: 'text/event-stream' },
                204: { description: 'nothing' },
            },
        })]);
        const operation = built.paths['/x']?.get;
        assert.deepEqual(operation?.security, []);
        assert.deepEqual(operation.responses['200'], { description: 'events', content: { 'text/event-stream': { schema: { type: 'string' } } } });
        assert.deepEqual(operation.responses['204'], { description: 'nothing' });
    });
});

void describe('more than one document in one process', () => {
    // As the contract registry will: api-time's, discord-bot's and pmd-world's
    // documents built side by side, sharing a component or not.
    const Shared = z.strictObject({ message: z.string() }).meta({ id: 'SpecSharedError' });
    const Announcement = z.strictObject({ text: z.string() }).meta({ id: 'SpecAnnouncement' });
    const World = z.strictObject({ name: z.string(), population: z.int() }).meta({ id: 'SpecWorld' });
    const bot = () => buildOpenApiDocument({
        info: { title: 'Bot', version: '1' },
        servers: [{ url: '/api/internal' }],
        tags: [{ name: 'Announce' }],
        securitySchemes: { internalToken: { type: 'http', scheme: 'bearer' } },
        security: [{ internalToken: [] }],
        routes: [defineRoute({
            operationId: 'announce', method: 'post', path: '/announce', tags: ['Announce'], summary: 'Post', body: Announcement,
            responses: { 202: { description: 'queued' }, 400: { description: 'bad', body: Shared } },
        })],
    });
    const worlds = () => buildOpenApiDocument({
        info: { title: 'Worlds', version: '1' },
        servers: [{ url: '/' }],
        tags: [{ name: 'Worlds' }],
        securitySchemes: {},
        security: [],
        routes: [defineRoute({
            operationId: 'listWorlds', method: 'get', path: '/worlds', tags: ['Worlds'], summary: 'List',
            responses: { 200: { description: 'worlds', body: z.array(World) }, 503: { description: 'down', body: Shared } },
        })],
    });

    void test('each holds only the components its own routes reach', () => {
        assert.deepEqual(Object.keys(bot().components.schemas), ['SpecAnnouncement', 'SpecSharedError']);
        assert.deepEqual(Object.keys(worlds().components.schemas), ['SpecSharedError', 'SpecWorld']);
        assert.deepEqual(Object.keys(build([route({})]).components.schemas), []);
    });

    void test('building one does not change another, in either order', () => {
        const first = JSON.stringify(bot());
        const other = JSON.stringify(worlds());
        assert.equal(JSON.stringify(bot()), first);
        assert.equal(JSON.stringify(worlds()), other);
    });

    void test('each keeps its own servers, tags and security', () => {
        const a = bot();
        const b = worlds();
        assert.deepEqual([a.servers, a.tags, a.security], [[{ url: '/api/internal' }], [{ name: 'Announce' }], [{ internalToken: [] }]]);
        assert.deepEqual([b.servers, b.tags, b.security], [[{ url: '/' }], [{ name: 'Worlds' }], []]);
        assert.deepEqual(Object.keys(b.components.securitySchemes), []);
    });

    void test('a shared component converts the same in each', () => {
        assert.deepEqual(bot().components.schemas['SpecSharedError'], worlds().components.schemas['SpecSharedError']);
    });

    void test('a route naming another document\'s scheme is refused, naming the document', () => {
        assert.throws(() => build([route({ security: [{ internalToken: [] }] })]), /http document "Fixture API": op names security scheme internalToken/);
    });

    void test('the same routes may be built into more than one document', () => {
        const routes = [route({ responses: { 200: { description: 'ok', body: Shared } } })];
        assert.deepEqual(build(routes).paths, build(routes, { info: { title: 'Copy', version: '2' } }).paths);
    });
});
