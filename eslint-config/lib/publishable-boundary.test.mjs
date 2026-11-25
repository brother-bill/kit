/**
 * The publishable boundary factory (publishable-boundary.mjs) and its wiring
 * into `createAngularConfig`, against a neutral fixture repository: the
 * `public` package will be published, `private/api` is a private library and
 * `apps/web` an app. The rule itself is rules/no-private-imports.test.mjs.
 * Run: `pnpm run test:eslint-plugin`.
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ESLint } from 'eslint';
import { createAngularConfig } from '../index.mjs';
import { isPublishable, noPrivateImportsOptions, publishableBoundaryConfig } from './publishable-boundary.mjs';

const root = join(tmpdir(), 'publishable-boundary-fixture');
const boundary = Object.freeze({
    root,
    publishablePackages: ['public'],
    privatePackages: ['@example/private-api', '@example/web'],
    privateDirectories: ['apps', 'private/api'],
});

describe('publishableBoundaryConfig', () => {
    it('lists a publishable package by its directory, relative to the root', () => {
        assert.ok(isPublishable(join(root, 'public'), boundary));
        assert.ok(!isPublishable(join(root, 'apps/web'), boundary));
        assert.ok(!isPublishable(join(root, 'public/src'), boundary));
        assert.ok(!isPublishable(root, boundary));
    });

    it('turns the rule on for a publishable package, with the private names and absolute directories', () => {
        assert.deepEqual(noPrivateImportsOptions(boundary), {
            packages: ['@example/private-api', '@example/web'],
            directories: [join(root, 'apps'), join(root, 'private/api')],
        });
        const [block, ...rest] = publishableBoundaryConfig(join(root, 'public'), boundary);
        assert.deepEqual(rest, []);
        assert.deepEqual(block.rules, { 'ngx-ui/no-private-imports': ['error', noPrivateImportsOptions(boundary)] });
        assert.ok(block.plugins['ngx-ui'].rules['no-private-imports']);
    });

    it('adds nothing for any other package, or without a boundary', () => {
        assert.deepEqual(publishableBoundaryConfig(join(root, 'apps/web'), boundary), []);
        assert.deepEqual(publishableBoundaryConfig(join(root, 'public')), []);
    });
});

describe('createAngularConfig applies the boundary it is given', () => {
    let fixture;
    before(() => {
        fixture = mkdtempSync(join(tmpdir(), 'publishable-boundary-'));
        for (const pkg of ['public', 'apps/web']) mkdirSync(join(fixture, pkg, 'src'), { recursive: true });
    });
    after(() => rmSync(fixture, { recursive: true, force: true }));

    const probes = [
        "import { EVENTS } from '@example/private-api/events';",
        "import { appConfig } from '@example/web';",
        "void import('@example/private-api');",
        "import { x } from '../../apps/web/src/app.config.mjs';",
        "import { y } from '../../private/api/src/index.mjs';",
    ];

    /**
     * The boundary messages (and any parse failure) a package's config draws
     * for the probes as `<pkg>/src/probe.mjs`. An .mjs probe needs no tsconfig.
     */
    async function lint(pkg, publishableBoundary) {
        const tsconfigRootDir = join(fixture, pkg);
        const eslint = new ESLint({
            cwd: tsconfigRootDir,
            overrideConfigFile: true,
            overrideConfig: createAngularConfig({ prefix: 'lib', tsconfigRootDir, publishableBoundary }),
        });
        const [result] = await eslint.lintText(probes.join('\n'), { filePath: join(tsconfigRootDir, 'src/probe.mjs') });
        return result.messages.filter(message => message.ruleId === 'ngx-ui/no-private-imports' || message.fatal);
    }

    it('refuses every probe in a publishable package', async () => {
        const messages = await lint('public', { ...boundary, root: fixture });
        assert.deepEqual(messages.map(message => [message.line, message.ruleId]),
            probes.map((_, index) => [index + 1, 'ngx-ui/no-private-imports']), JSON.stringify(messages));
    });

    it('leaves an unlisted package alone', async () => {
        assert.deepEqual(await lint('apps/web', { ...boundary, root: fixture }), []);
    });

    it('turns nothing on without a boundary', async () => {
        assert.deepEqual(await lint('public', undefined), []);
    });
});
