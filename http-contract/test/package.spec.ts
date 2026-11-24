import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';

// Compiled to .test-dist/test/, so the package root is two levels up.
const ROOT = join(__dirname, '..', '..');

interface Manifest {
    dependencies?: Record<string, string>;
    optionalDependencies?: Record<string, string>;
    peerDependencies?: Record<string, string>;
}
const manifest = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as Manifest;

// The decision (libs/contracts/docs/zod-source-of-truth.md, item 6): zod as a
// peer and nothing else, so a contract library that cannot load
// @singularity/contracts (pmd-contracts, in pmd-world's image) can use it.
void test('zod is its one peer, and it has no dependencies', () => {
    assert.deepEqual(Object.keys(manifest.peerDependencies ?? {}), ['zod']);
    assert.deepEqual(manifest.dependencies ?? {}, {});
    assert.deepEqual(manifest.optionalDependencies ?? {}, {});
});

void test('the source imports only zod and its own files', () => {
    const offenders: string[] = [];
    for (const entry of readdirSync(join(ROOT, 'src'), { withFileTypes: true, recursive: true })) {
        if (!entry.isFile() || !entry.name.endsWith('.ts')) continue;
        const file = join(entry.parentPath, entry.name);
        for (const [, specifier] of readFileSync(file, 'utf8').matchAll(/^\s*(?:import|export)\b[^;]*?from\s+['"]([^'"]+)['"]/gm)) {
            if (specifier !== 'zod' && !specifier.startsWith('./')) offenders.push(`${relative(ROOT, file)}: ${specifier}`);
        }
    }
    assert.deepEqual(offenders, []);
});

void test('the compiled entry point exports the API and loads nothing but zod', () => {
    // A separate, ordinary Node process: no TS loader, resolving the package by name.
    const result = execFileSync(process.execPath, ['-e', `
        const assert = require('node:assert/strict');
        const Module = require('node:module');
        const original = Module._load;
        const loaded = new Set();
        Module._load = function (id, ...args) { loaded.add(id); return original.call(this, id, ...args); };
        const api = require('@singularity/http-contract');
        assert.ok(require.resolve('@singularity/http-contract').endsWith('/dist/index.js'));
        for (const name of ['defineRoute', 'requirementsOf', 'routeBody', 'buildOpenApiDocument', 'componentUri', 'intParam', 'boolParam', 'doc', 'routeRequest']) {
            assert.equal(typeof api[name], 'function', name);
        }
        // Relative ids are the package's own files and zod's.
        const outside = [...loaded].filter(id => id !== '@singularity/http-contract' && id !== 'zod' && !id.startsWith('.'));
        assert.deepEqual(outside, []);
        process.stdout.write('resolved');
    `], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(result, 'resolved');
});
