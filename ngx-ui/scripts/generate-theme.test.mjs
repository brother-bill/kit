// node --test scripts/generate-theme.test.mjs
//
// The generator is also the package's `ngx-ui-gen-theme` bin: each app runs it
// from its own directory with its own config and output path. These pin the
// parts of that contract an app relies on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const GENERATOR = resolve(here, 'generate-theme.mjs');
const LIB_CONFIG = resolve(here, '../src/lib/styles/themes/theme.config.json');

const run = (args, cwd) => spawnSync(process.execPath, [GENERATOR, ...args], { cwd, encoding: 'utf8' });

/** A throwaway consumer package: its own package.json and brand config. */
function fixtureApp(t, name = '@fixture/app') {
    const root = mkdtempSync(join(tmpdir(), 'ngx-ui-gen-theme-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    mkdirSync(join(root, 'src'));
    writeFileSync(join(root, 'package.json'), JSON.stringify({ name, private: true }));
    const cfg = JSON.parse(readFileSync(LIB_CONFIG, 'utf8'));
    writeFileSync(join(root, 'src/brand.config.json'), JSON.stringify({ ...cfg, name: 'fixture' }));
    return root;
}

const APP_ARGS = ['--config', 'src/brand.config.json', '--out', 'src/generated-colors.scss'];

test("ngx-ui's own committed partial is up to date", () => {
    const r = run(['--check'], resolve(here, '..'));
    assert.equal(r.status, 0, r.stderr);
});

test('an app run from its own directory writes inside it and names its own gen:theme', t => {
    const app = fixtureApp(t);
    const r = run(APP_ARGS, app);
    assert.equal(r.status, 0, r.stderr);
    const scss = readFileSync(join(app, 'src/generated-colors.scss'), 'utf8');
    assert.match(scss, /^\/\/ Regenerate: pnpm --filter @fixture\/app run gen:theme\n/m);
    assert.doesNotMatch(scss, /@singularity\/ngx-ui/);
    assert.match(scss, /^\/\/ Config: fixture — /m);
});

test('the output does not depend on the working directory', t => {
    const app = fixtureApp(t);
    assert.equal(run(APP_ARGS, app).status, 0);
    const fromApp = readFileSync(join(app, 'src/generated-colors.scss'), 'utf8');
    // The same files, addressed from the parent directory.
    const rel = app.split('/').pop();
    const fromParent = run(
        ['--check', '--config', `${rel}/src/brand.config.json`, '--out', `${rel}/src/generated-colors.scss`],
        dirname(app),
    );
    assert.equal(fromParent.status, 0, fromParent.stderr);
    assert.equal(readFileSync(join(app, 'src/generated-colors.scss'), 'utf8'), fromApp);
});

test('--check passes on a fresh partial and fails on a stale one, without writing', t => {
    const app = fixtureApp(t);
    assert.equal(run(APP_ARGS, app).status, 0);
    assert.equal(run(['--check', ...APP_ARGS], app).status, 0);

    const out = join(app, 'src/generated-colors.scss');
    const stale = readFileSync(out, 'utf8').replace('run gen:theme', 'run gen:theme:old');
    writeFileSync(out, stale);
    const r = run(['--check', ...APP_ARGS], app);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /stale/);
    assert.equal(readFileSync(out, 'utf8'), stale);
});
