/**
 * What the converted YAML (libs/contracts/scripts/yaml-to-zod) needs from the
 * builder beyond the spike: response headers, other media types, declared
 * components, `defaultedProperties: 'optional'`, the number codec, and the
 * corrections the whole spec exercises.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { z } from 'zod';
import { intParam, numParam } from '../src/params';
import { build, route } from './fixtures';

const json = (schema: unknown) => ({ 'application/json': { schema } });

void describe('responses', () => {
    void test('carry headers, described by their schemas, required only when required', () => {
        const built = build([route({ responses: { 429: {
            description: 'slow down',
            headers: z.object({ 'Retry-After': z.int().min(1).optional().meta({ description: 'Seconds.' }), 'X-Id': z.string() }),
        } } })]);
        assert.deepEqual(built.paths['/x']?.get?.responses['429'], {
            description: 'slow down',
            headers: {
                'Retry-After': { description: 'Seconds.', schema: { type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER } },
                'X-Id': { required: true, schema: { type: 'string' } },
            },
        });
    });

    void test('carry the same response in other media types', () => {
        const Values = z.record(z.string(), z.string()).meta({ id: 'ConvValues' });
        const built = build([route({ responses: { 200: { description: 'values', body: Values, alternatives: { 'text/plain': z.string() } } } })]);
        assert.deepEqual(built.paths['/x']?.get?.responses['200']?.content, {
            ...json({ $ref: '#/components/schemas/ConvValues' }),
            'text/plain': { schema: { type: 'string' } },
        });
        assert.throws(() => build([route({ responses: { 200: { description: 'x', body: Values, alternatives: { 'application/json': z.string() } } } })]), /declares application\/json twice/);
    });
});

void describe('declared components', () => {
    void test('are in the document whether or not a route reaches them, in their response form', () => {
        const Lonely = z.strictObject({ a: z.string().default('x') }).meta({ id: 'ConvLonely' });
        const built = build([route({})], { components: [Lonely] });
        assert.deepEqual(built.components.schemas['ConvLonely'], { type: 'object', properties: { a: { type: 'string', default: 'x' } }, required: ['a'], additionalProperties: false });
        assert.throws(() => build([route({})], { components: [z.string()] }), /declared component has no/);
    });
});

void describe('componentIds', () => {
    void test('name components the schemas themselves do not, as `.meta({ id })` would', () => {
        const Inner = z.strictObject({ n: z.int() }).meta({ description: 'inner' });
        const Outer = z.strictObject({ inner: Inner, list: z.array(Inner) });
        const Lonely = z.enum(['a', 'b']);
        const componentIds = new Map<z.ZodType, string>([[Inner, 'IdsInner'], [Outer, 'IdsOuter'], [Lonely, 'IdsLonely']]);
        const built = build([route({ responses: { 200: { description: 'ok', body: Outer } } })], { components: [Lonely], componentIds });
        assert.deepEqual(built.paths['/x']?.get?.responses['200'], { description: 'ok', content: json({ $ref: '#/components/schemas/IdsOuter' }) });
        assert.deepEqual(built.components.schemas['IdsOuter'], { type: 'object', properties: {
            inner: { $ref: '#/components/schemas/IdsInner' }, list: { type: 'array', items: { $ref: '#/components/schemas/IdsInner' } },
        }, required: ['inner', 'list'], additionalProperties: false });
        assert.deepEqual(built.components.schemas['IdsInner'], { description: 'inner', type: 'object', properties: { n: { type: 'integer', minimum: -9007199254740991, maximum: 9007199254740991 } }, required: ['n'], additionalProperties: false });
        assert.deepEqual(built.components.schemas['IdsLonely'], { type: 'string', enum: ['a', 'b'] });
        // The schemas carry no id, so a tool converting one alone writes it inline.
        assert.equal(z.globalRegistry.get(Outer)?.id, undefined);
        assert.equal((z.toJSONSchema(Outer) as { $ref?: string }).$ref, undefined);
    });

    void test('refuse one id for two schemas', () => {
        const componentIds = new Map<z.ZodType, string>([[z.string(), 'IdsTwice'], [z.number(), 'IdsTwice']]);
        assert.throws(() => build([route({})], { componentIds }), /component id IdsTwice names two different schemas/);
    });
});

void describe("defaultedProperties: 'optional'", () => {
    const Command = z.strictObject({ action: z.enum(['plan']), prune: z.boolean().default(false) }).meta({ id: 'ConvCommand' });
    const routes = [
        route({ operationId: 'create', method: 'post', body: Command }),
        route({ operationId: 'list', path: '/y', responses: { 200: { description: 'ok', body: z.array(Command) } } }),
    ];

    void test('lets a request and a response share a component with a default, as OpenAPI means `default`', () => {
        assert.throws(() => build(routes), /ConvCommand converts differently/);
        const built = build(routes, { defaultedProperties: 'optional' });
        assert.deepEqual(built.components.schemas['ConvCommand']?.['required'], ['action']);
    });

    void test('drops what zod restates beside a reference to such a component', () => {
        const Holder = z.strictObject({ command: Command.meta({ description: 'The command.' }) }).meta({ id: 'ConvHolder' });
        const built = build([route({ responses: { 200: { description: 'ok', body: Holder } } })], { defaultedProperties: 'optional' });
        assert.deepEqual((built.components.schemas['ConvHolder']?.['properties'] as Record<string, unknown>)['command'], { description: 'The command.', $ref: '#/components/schemas/ConvCommand' });
    });
});

void describe("strippedObjects: 'open'", () => {
    const Pokemon = z.object({ species: z.string().max(20) }).meta({ id: 'ConvPokemon' });
    const routes = [
        route({ operationId: 'store', method: 'put', body: Pokemon }),
        route({ operationId: 'read', path: '/y', responses: { 200: { description: 'ok', body: z.strictObject({ party: z.array(Pokemon) }) } } }),
    ];

    void test('lets a request and a response share a stripping z.object, open on both sides', () => {
        assert.throws(() => build(routes), /ConvPokemon converts differently/);
        const built = build(routes, { strippedObjects: 'open' });
        assert.deepEqual(built.components.schemas['ConvPokemon'], { type: 'object', properties: { species: { type: 'string', maxLength: 20 } }, required: ['species'] });
    });

    void test('leaves strict and loose objects as they are, and drops what zod restates beside a reference', () => {
        const Holder = z.strictObject({ strict: z.strictObject({ a: z.string() }), loose: z.looseObject({ a: z.string() }), pokemon: Pokemon.meta({ description: 'The one.' }) }).meta({ id: 'ConvStripHolder' });
        const built = build([route({ responses: { 200: { description: 'ok', body: Holder } } })], { strippedObjects: 'open' });
        const holder = built.components.schemas['ConvStripHolder'] as { additionalProperties?: unknown; properties: Record<string, Record<string, unknown>> };
        assert.equal(holder.additionalProperties, false);
        assert.equal(holder.properties['strict']['additionalProperties'], false);
        assert.equal(holder.properties['loose']['additionalProperties'], true);
        assert.deepEqual(holder.properties['pokemon'], { description: 'The one.', $ref: '#/components/schemas/ConvPokemon' });
    });
});

void describe('corrections the converted spec needs', () => {
    const emitted = (schema: z.ZodType) => {
        const built = build([route({ responses: { 200: { description: 'ok', body: z.strictObject({ v: schema }) } } })]);
        const body = built.paths['/x']?.get?.responses['200']?.content?.['application/json']?.schema as { properties: Record<string, unknown> };
        return body.properties['v'];
    };

    void test('a numeric enum is an integer enum, of one value too; a boolean literal keeps const', () => {
        assert.deepEqual(emitted(z.literal([0, 1])), { type: 'integer', enum: [0, 1] });
        assert.deepEqual(emitted(z.literal(409)), { type: 'integer', enum: [409] });
        assert.deepEqual(emitted(z.literal(true)), { type: 'boolean', const: true });
        const Team = z.literal([0, 1]).meta({ id: 'ConvTeam' });
        assert.deepEqual(emitted(Team.meta({ description: 'A team.' })), { description: 'A team.', $ref: '#/components/schemas/ConvTeam' });
    });

    void test('a format beside an author\'s pattern keeps both, without zod\'s regex', () => {
        assert.deepEqual(emitted(z.uuid().regex(/^[0-9a-f-]{36}$/)), { type: 'string', format: 'uuid', pattern: '^[0-9a-f-]{36}$' });
        assert.deepEqual(emitted(z.url().max(9).regex(/^https:/)), { type: 'string', format: 'uri', maxLength: 9, pattern: '^https:' });
    });

    void test('a loose object is additionalProperties: true; a nullable inline object is type [object, null]', () => {
        assert.deepEqual(emitted(z.looseObject({ a: z.string() })), { type: 'object', properties: { a: { type: 'string' } }, required: ['a'], additionalProperties: true });
        assert.deepEqual(emitted(z.strictObject({ a: z.string() }).nullable()), { type: ['object', 'null'], properties: { a: { type: 'string' } }, required: ['a'], additionalProperties: false });
    });

    void test('a loose object with no properties is a bare object, nullable too', () => {
        assert.deepEqual(emitted(z.looseObject({})), { type: 'object' });
        assert.deepEqual(emitted(z.looseObject({}).nullable()), { type: ['object', 'null'] });
        assert.deepEqual(emitted(z.strictObject({})), { type: 'object', properties: {}, additionalProperties: false });
        assert.deepEqual(emitted(z.record(z.string(), z.unknown())), { type: 'object', additionalProperties: true });
    });

    void test('a nullable inline enum is type [T, null] with null among its values, beside its description', () => {
        assert.deepEqual(emitted(z.enum(['low', 'high']).nullable().meta({ description: 'Effort.' })),
            { type: ['string', 'null'], enum: ['low', 'high', null], description: 'Effort.' });
        const Level = z.enum(['low', 'high']).meta({ id: 'ConvLevel' });
        assert.deepEqual(emitted(Level.nullable()), { oneOf: [{ $ref: '#/components/schemas/ConvLevel' }, { type: 'null' }] });
    });
});

void describe('documentRequired', () => {
    const Sort = z.enum(['date', 'amount']).default('date').meta({ id: 'ConvSort' });
    const Meta = z.strictObject({
        column: Sort.meta({ documentRequired: true }),
        days: z.int().min(1).default(14).meta({ documentRequired: true, description: 'Days.' }),
        page: z.int().default(1),
    }).meta({ id: 'ConvSortMeta' });

    void test('keeps a defaulted response property in required, and is not written', () => {
        const built = build([route({ responses: { 200: { description: 'ok', body: Meta } } })], { defaultedProperties: 'optional' });
        const meta = built.components.schemas['ConvSortMeta'] as { required: string[]; properties: Record<string, unknown> };
        assert.deepEqual(meta.required, ['column', 'days']);
        assert.deepEqual(meta.properties['column'], { $ref: '#/components/schemas/ConvSort' });
        assert.deepEqual(meta.properties['days'], { type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER, default: 14, description: 'Days.' });
        assert.equal(JSON.stringify(built).includes('documentRequired'), false);
        assert.deepEqual(Meta.parse({}), { column: 'date', days: 14, page: 1 });
    });
});

void describe('parameter codecs', () => {
    void test('intParam carries bounds; numParam decodes a plain decimal only', () => {
        const limit = intParam(z.int().min(1).max(100));
        assert.equal(limit.parse('42'), 42);
        assert.equal(limit.safeParse('0').success, false);
        const ratio = numParam(z.number().min(0));
        assert.equal(ratio.parse('2.5'), 2.5);
        for (const value of ['1e3', '+1', ' 1', '', '0x10', '-1', '1.']) assert.equal(ratio.safeParse(value).success, false, value);
        const built = build([route({ query: z.object({ ratio: numParam(z.number().min(0)).optional() }) })]);
        assert.deepEqual(built.paths['/x']?.get?.parameters, [{ name: 'ratio', in: 'query', required: false, schema: { type: 'number', minimum: 0 } }]);
    });

    void test('a parameter referencing a component drops the default beside its $ref; an inline one keeps it', () => {
        const Granularity = z.enum(['day', 'week']).meta({ id: 'Granularity' });
        const built = build([route({ query: z.object({ granularity: Granularity.default('day'), size: z.enum(['s', 'm']).default('s') }) })]);
        assert.deepEqual(built.paths['/x']?.get?.parameters, [
            { name: 'granularity', in: 'query', required: false, schema: { $ref: '#/components/schemas/Granularity' } },
            { name: 'size', in: 'query', required: false, schema: { type: 'string', enum: ['s', 'm'], default: 's' } },
        ]);
    });
});
