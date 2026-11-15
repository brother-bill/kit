import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { z } from 'zod';
import { boolParam, intParam } from '../src/params';
import { build, route } from './fixtures';

void describe('intParam', () => {
    void test('decodes a decimal integer string and encodes it back', () => {
        assert.equal(intParam().parse('42'), 42);
        assert.equal(intParam().parse('-7'), -7);
        assert.equal(z.encode(intParam(), 42), '42');
    });

    void test('refuses what z.coerce.number() would take', () => {
        for (const value of ['', ' 1', '1.0', '1e3', '0x10', '+1', '1 ', 'one', String(2 ** 60)]) {
            assert.equal(intParam().safeParse(value).success, false, JSON.stringify(value));
        }
    });

    void test('is an `integer` parameter in the document, required unless optional', () => {
        const parameters = build([route({ path: '/x/{id}', params: z.object({ id: intParam() }), query: z.object({ page: intParam().optional() }) })])
            .paths['/x/{id}']?.get?.parameters;
        const integer = { type: 'integer', minimum: Number.MIN_SAFE_INTEGER, maximum: Number.MAX_SAFE_INTEGER };
        assert.deepEqual(parameters, [
            { name: 'id', in: 'path', required: true, schema: integer },
            { name: 'page', in: 'query', required: false, schema: integer },
        ]);
    });
});

void describe('boolParam', () => {
    void test('is exactly `true` or `false`', () => {
        assert.equal(boolParam().parse('true'), true);
        assert.equal(boolParam().parse('false'), false);
        for (const value of ['TRUE', 'True', '1', '0', 'yes', 'on', '']) assert.equal(boolParam().safeParse(value).success, false, value);
    });

    void test('is a `boolean` parameter with its default, optional to send', () => {
        const query = z.object({ include: boolParam().default(true).meta({ description: 'Include it.' }) });
        assert.deepEqual(build([route({ query })]).paths['/x']?.get?.parameters, [
            { name: 'include', in: 'query', required: false, description: 'Include it.', schema: { type: 'boolean', default: true } },
        ]);
        assert.deepEqual(query.parse({}), { include: true });
    });
});
