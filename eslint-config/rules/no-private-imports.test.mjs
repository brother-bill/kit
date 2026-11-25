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

const root = '/repo';
const filename = `${root}/libs/kit/ngx-utils/src/lib/services/posthog/posthog.service.ts`;
const options = [{
    packages: ['@singularity/contracts', '@singularity/http-contract', '@singularity/tt-budget'],
    directories: [`${root}/apps`, `${root}/libs/contracts`, `${root}/libs/kit/http-contract`],
}];

const tester = new RuleTester({ languageOptions: { parser: tseslint.parser } });

const invalid = (code, messageId = 'privatePackage') => ({ code, filename, options, errors: [{ messageId }] });

tester.run('no-private-imports', noPrivateImports, {
    valid: [
        "import { inject } from '@angular/core';",
        "import { ThemeService } from '@singularity/ngx-utils';",
        "import type { PostHog } from 'posthog-js';",
        // Its own files, however deep.
        "import { UTILS_CONFIG } from '../../utils-config.token';",
        "export * from './attribution';",
        // A name that only starts like a private package.
        "import { x } from '@singularity/contracts-free';",
        "import { x } from '@other/contracts';",
        // A computed specifier cannot be resolved; nothing to check.
        'const name = "x"; void import(name);',
        // A folder of its own that happens to be called apps.
        "import { x } from './apps/x';",
    ].map(code => ({ code, filename, options })),
    invalid: [
        invalid("import { ATTRIBUTION_PARAMS } from '@singularity/contracts/analytics-events';"),
        invalid("import type { FunnelEventProperties } from '@singularity/contracts/analytics-events';"),
        invalid("import type { Plan } from '@singularity/contracts';"),
        invalid("import { schemas } from '@singularity/http-contract';"),
        invalid("export { ATTRIBUTION_PARAMS } from '@singularity/contracts/analytics-events';"),
        invalid("export * from '@singularity/contracts/angular';"),
        invalid("export type * from '@singularity/contracts';"),
        invalid("void import('@singularity/contracts/analytics-events');"),
        invalid('void import(`@singularity/contracts`);'),
        invalid("type Events = typeof import('@singularity/contracts/analytics-events');"),
        invalid("import contracts = require('@singularity/contracts');"),
        invalid("const contracts = require('@singularity/contracts');"),
        // An app, by package name or by path.
        invalid("import { appConfig } from '@singularity/tt-budget';"),
        invalid("import { x } from '../../../../../../../apps/tt-budget/src/app/app.config';", 'privatePath'),
        invalid("import { x } from '../../../../../../../apps/pmd-online/src/main';", 'privatePath'),
        // A private library by path (also LIB-02, by the library boundary).
        invalid("import { x } from '../../../../../../contracts/src/analytics-events';", 'privatePath'),
        invalid("import { x } from '/repo/libs/kit/http-contract/src/index';", 'privatePath'),
    ],
});
