import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { doc } from '../src/text';

void describe('doc``', () => {
    void test('reads as a YAML literal block', () => {
        assert.equal(doc`
            First line.
              Indented.

            After a blank line.
        `, 'First line.\n  Indented.\n\nAfter a blank line.\n');
    });

    void test('drops trailing spaces and interpolates values', () => {
        const name = 'cookie';
        assert.equal(doc`
            Read from the ${name}.   
            Two.
        `, 'Read from the cookie.\nTwo.\n');
    });

    void test('a single line still ends with one newline', () => {
        assert.equal(doc`One line.`, 'One line.\n');
    });
});
