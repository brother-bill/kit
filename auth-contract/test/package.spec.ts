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

// Framework-free (epic 74): a client calls api-time's auth routes with this
// package and zod alone, never loading @singularity/contracts (Angular, the
// generated client).
void test('zod is its one peer, and http-contract its one dependency', () => {
    assert.deepEqual(Object.keys(manifest.peerDependencies ?? {}), ['zod']);
    assert.deepEqual(Object.keys(manifest.dependencies ?? {}), ['@singularity/http-contract']);
    assert.deepEqual(manifest.optionalDependencies ?? {}, {});
});

void test('the source imports only zod, http-contract and its own files', () => {
    const offenders: string[] = [];
    for (const entry of readdirSync(join(ROOT, 'src'), { withFileTypes: true, recursive: true })) {
        if (!entry.isFile() || !entry.name.endsWith('.ts')) continue;
        const file = join(entry.parentPath, entry.name);
        for (const [, specifier] of readFileSync(file, 'utf8').matchAll(/^\s*(?:import|export)\b[^;]*?from\s+['"]([^'"]+)['"]/gm)) {
            if (specifier !== 'zod' && specifier !== '@singularity/http-contract' && !specifier.startsWith('./')) {
                offenders.push(`${relative(ROOT, file)}: ${specifier}`);
            }
        }
    }
    assert.deepEqual(offenders, []);
});

void test('the compiled entry point exports the routes and loads nothing but zod and http-contract', () => {
    // A separate, ordinary Node process: no TS loader, resolving the package by name.
    const result = execFileSync(process.execPath, ['-e', `
        const assert = require('node:assert/strict');
        const Module = require('node:module');
        const original = Module._load;
        const loaded = new Set();
        Module._load = function (id, ...args) { loaded.add(id); return original.call(this, id, ...args); };
        const api = require('@singularity/auth-contract');
        assert.ok(require.resolve('@singularity/auth-contract').endsWith('/dist/index.js'));
        for (const name of ['getCurrentUser', 'refreshToken', 'logout', 'authenticateWithGoogleIdToken']) {
            assert.equal(typeof api[name].operationId, 'string', name);
        }
        for (const name of ['UserPublic', 'AuthFlowResult', 'ErrorResponse']) {
            assert.equal(typeof api[name].safeParse, 'function', name);
        }
        // Relative ids are the packages' own files and zod's.
        const outside = [...loaded].filter(id => !['@singularity/auth-contract', '@singularity/http-contract', 'zod'].includes(id) && !id.startsWith('.'));
        assert.deepEqual(outside, []);
        process.stdout.write('resolved');
    `], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(result, 'resolved');
});
