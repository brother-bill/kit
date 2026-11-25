/**
 * `ngx-ui/no-private-imports`. Its wiring into the publishable packages is
 * lib/publishable-boundary.test.mjs. Run:
 * `pnpm run test:eslint-plugin`.
 */
import { describe, it } from 'node:test';
import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import noPrivateImports from './no-private-imports.mjs';

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

// Neutral fixtures: a repository at /repo whose `public` package will be
// published, two private libraries and an app.
const root = '/repo';
const filename = `${root}/public/src/thing.service.ts`;
const options = [{
    packages: ['@example/private-api', '@example/private-http', '@example/web'],
    directories: [`${root}/apps`, `${root}/private/api`, `${root}/private/http`],
}];

const tester = new RuleTester({ languageOptions: { parser: tseslint.parser } });

const invalid = (code, messageId = 'privatePackage') => ({ code, filename, options, errors: [{ messageId }] });

tester.run('no-private-imports', noPrivateImports, {
    valid: [
        "import { inject } from '@angular/core';",
        "import { ThemeService } from '@example/public';",
        "import type { PostHog } from 'posthog-js';",
        // Its own files, however deep.
        "import { CONFIG } from '../src/config.token';",
        "export * from './attribution';",
        // A name that only starts like a private package.
        "import { x } from '@example/private-api-free';",
        "import { x } from '@other/private-api';",
        // A computed specifier cannot be resolved; nothing to check.
        'const name = "x"; void import(name);',
        // A folder of its own that happens to be called apps.
        "import { x } from './apps/x';",
    ].map(code => ({ code, filename, options })),
    invalid: [
        invalid("import { EVENTS } from '@example/private-api/events';"),
        invalid("import type { EventProperties } from '@example/private-api/events';"),
        invalid("import type { Plan } from '@example/private-api';"),
        invalid("import { schemas } from '@example/private-http';"),
        invalid("export { EVENTS } from '@example/private-api/events';"),
        invalid("export * from '@example/private-api/angular';"),
        invalid("export type * from '@example/private-api';"),
        invalid("void import('@example/private-api/events');"),
        invalid('void import(`@example/private-api`);'),
        invalid("type Events = typeof import('@example/private-api/events');"),
        invalid("import api = require('@example/private-api');"),
        invalid("const api = require('@example/private-api');"),
        // An app, by package name or by path.
        invalid("import { appConfig } from '@example/web';"),
        invalid("import { x } from '../../apps/web/src/app/app.config';", 'privatePath'),
        invalid("import { x } from '../../apps/game/src/main';", 'privatePath'),
        // A private library by path, relative or absolute.
        invalid("import { x } from '../../private/api/src/events';", 'privatePath'),
        invalid("import { x } from '/repo/private/http/src/index';", 'privatePath'),
    ],
});
