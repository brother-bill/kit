// node --test libs/kit/eslint-config/lib/publishable-boundary.test.mjs (pnpm run test:eslint-plugin)
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import process from 'node:process';
import {
    appPackageNames,
    forbiddenPackages,
    isPublishable,
    PRIVATE_LIBRARIES,
    PUBLISHABLE_PACKAGES,
    REPO_ROOT,
} from './publishable-boundary.mjs';

const eslintBin = join(createRequire(import.meta.url).resolve('eslint/package.json'), '../bin/eslint.js');

/**
 * The boundary messages (and any parse failure) the package's own `eslint`
 * run draws for `code` as `<pkg>/src/lib/probe.mjs`. One process per package,
 * as `pnpm exec eslint .` there: typescript-eslint refuses a second package's
 * tsconfigRootDir in the same process. An .mjs probe needs no tsconfig entry,
 * and the rule covers every script extension.
 */
function lint(pkg, code) {
    let output;
    try {
        output = execFileSync(process.execPath, [eslintBin, '--stdin', '--stdin-filename', 'src/lib/probe.mjs', '--format', 'json'],
            { cwd: join(REPO_ROOT, pkg), input: code, encoding: 'utf8' });
    } catch (error) {
        // Exit code 1 is "problems found"; anything else is a broken run.
        if (error.status !== 1) throw error;
        output = error.stdout;
    }
    return JSON.parse(output)[0].messages.filter(message => message.ruleId === 'ngx-ui/no-private-imports' || message.fatal);
}

const probes = [
    "import { ATTRIBUTION_PARAMS } from '@singularity/contracts/analytics-events';",
    "export { schemas } from '@singularity/http-contract';",
    "import { appConfig } from '@singularity/tt-marketing';",
    "void import('@singularity/contracts');",
    "import { x } from '../../../../../apps/tt-budget/src/app/app.config';",
];

describe('the publishable packages refuse private imports, through their own eslint.config.mjs', () => {
    for (const pkg of PUBLISHABLE_PACKAGES) {
        it(pkg, () => {
            assert.ok(isPublishable(join(REPO_ROOT, pkg)));
            const messages = lint(pkg, probes.join('\n'));
            assert.deepEqual(messages.map(message => [message.line, message.ruleId]),
                probes.map((_, index) => [index + 1, 'ngx-ui/no-private-imports']), JSON.stringify(messages));
        });
    }

    it('an app keeps importing the contracts it owns', () => {
        assert.ok(!isPublishable(join(REPO_ROOT, 'apps/tt-budget')));
        const messages = lint('apps/tt-budget', probes[0]);
        assert.deepEqual(messages, []);
    });
});

describe('the publishable packages declare nothing private', () => {
    const forbidden = forbiddenPackages();
    for (const pkg of PUBLISHABLE_PACKAGES) {
        it(`${pkg}/package.json`, () => {
            const manifest = JSON.parse(readFileSync(join(REPO_ROOT, pkg, 'package.json'), 'utf8'));
            for (const field of ['dependencies', 'peerDependencies', 'devDependencies', 'optionalDependencies']) {
                const declared = Object.keys(manifest[field] ?? {}).filter(name => forbidden.includes(name));
                assert.deepEqual(declared, [], `${pkg} ${field} declares a private package`);
            }
        });
    }
});

describe('what counts as private', () => {
    it('both API contract libraries', () => {
        assert.deepEqual(Object.keys(PRIVATE_LIBRARIES).sort(), ['@singularity/contracts', '@singularity/http-contract']);
    });

    it('every app, checked out or not', () => {
        const apps = appPackageNames();
        // In-tree apps by manifest; submodules by directory, initialised or not.
        for (const name of ['@singularity/tt-budget', '@singularity/tt-marketing', '@singularity/pmd-online', '@singularity/api-time']) {
            assert.ok(apps.includes(name), `${name} is missing from ${apps.join(', ')}`);
        }
        assert.ok(!apps.some(name => name.startsWith('@singularity/ngx-')), 'a library is not an app');
    });
});
