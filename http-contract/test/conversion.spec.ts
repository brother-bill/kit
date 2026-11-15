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
});
