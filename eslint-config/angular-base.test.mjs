/**
 * The shared base (`createAngularConfig` in eslint.angular-base.config.mjs)
 * hands every component's inline `template:` to the template, a11y and ngx-ui
 * rules, which are all scoped to `**\/*.html` (audit LIB-40: in most packages
 * the inline templates are the majority). Run: `pnpm run test:eslint-plugin`.
 *
 * Lints real files through the real config, so it fails if the processor is
 * dropped, scoped away from components, or stops reaching a rule family.
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ESLint } from 'eslint';
import { createAngularConfig } from '../eslint.angular-base.config.mjs';
import a11yConfig from '../eslint.angular-a11y.config.mjs';
import ngxUiPlugin from './index.mjs';

/** A component whose inline template breaks one rule of each family. */
const component = `declare function Component(meta: unknown): ClassDecorator;

@Component({
    selector: 'app-x',
    template: \`
        <p>Intro</p>
        <div (click)="go()">Open</div>
        <button>Save</button>
    \`,
})
export class XComponent {
    go(): void {
        return;
    }
}
`;

/** The same markup as an external template, the case that always worked. */
const external = `<div (click)="go()">Open</div>
<button>Save</button>
`;

const templateRules = [
    '@angular-eslint/template/click-events-have-key-events',
    '@angular-eslint/template/interactive-supports-focus',
    '@angular-eslint/template/button-has-type',
    'ngx-ui/prefer-lib-btn',
];

describe('createAngularConfig: inline templates', () => {
    let dir;
    const results = {};

    before(async () => {
        dir = mkdtempSync(join(tmpdir(), 'angular-base-'));
        writeFileSync(
            join(dir, 'tsconfig.json'),
            JSON.stringify({
                compilerOptions: { strict: true, experimentalDecorators: true, noEmit: true },
                include: ['*.ts'],
            }),
        );
        writeFileSync(join(dir, 'x.component.ts'), component);
        writeFileSync(join(dir, 'x.component.spec.ts'), component);
        writeFileSync(join(dir, 'y.component.html'), external);

        const eslint = new ESLint({
            cwd: dir,
            overrideConfigFile: true,
            overrideConfig: createAngularConfig({
                prefix: 'app',
                tsconfigRootDir: dir,
                includeA11y: true,
                a11yConfig,
                additionalRules: [...ngxUiPlugin.configs.recommended],
            }),
        });
        for (const result of await eslint.lintFiles(['.'])) {
            const name = result.filePath.slice(dir.length + 1);
            results[name] = result.messages;
        }
    });
    after(() => rmSync(dir, { recursive: true, force: true }));

    const rulesIn = name => new Set((results[name] ?? []).map(m => m.ruleId));

    it('parses the component and its template without a fatal error', () => {
        const fatal = results['x.component.ts'].filter(m => m.fatal);
        assert.deepEqual(fatal, []);
    });

    for (const rule of templateRules) {
        it(`runs ${rule} on an inline template`, () => {
            assert.ok(
                rulesIn('x.component.ts').has(rule),
                [...rulesIn('x.component.ts')].join(', '),
            );
        });
        it(`still runs ${rule} on an external template`, () => {
            assert.ok(rulesIn('y.component.html').has(rule));
        });
    }

    it('reports at the template line in the .ts file', () => {
        const click = results['x.component.ts'].find(
            m => m.ruleId === '@angular-eslint/template/click-events-have-key-events',
        );
        assert.equal(click.line, 7);
        const button = results['x.component.ts'].find(m => m.ruleId === 'ngx-ui/prefer-lib-btn');
        assert.equal(button.line, 8);
    });

    it('leaves spec templates alone: they are fixtures, not UI', () => {
        const inSpec = [...rulesIn('x.component.spec.ts')].filter(
            r => r?.startsWith('@angular-eslint/template/') || r?.startsWith('ngx-ui/'),
        );
        assert.deepEqual(inSpec, []);
    });
});

/**
 * Every component is OnPush (audit CT-07): an error in-tree, a warning in a
 * package that is its own repository until it adopts the rule there, and
 * never in a spec, whose test hosts are fixtures rather than UI.
 */
describe('createAngularConfig: OnPush change detection', () => {
    const RULE = '@angular-eslint/prefer-on-push-component-change-detection';
    const decorator = `declare function Component(meta: unknown): ClassDecorator;
declare const ChangeDetectionStrategy: { OnPush: number; Default: number };
`;
    const plain = `${decorator}
@Component({ selector: 'app-plain', template: '<p>Plain</p>' })
export class PlainComponent {}
`;
    const onPush = `${decorator}
@Component({
    selector: 'app-fast',
    template: '<p>Fast</p>',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FastComponent {}
`;

    async function lint({ ownRepository }) {
        const dir = mkdtempSync(join(tmpdir(), 'angular-base-onpush-'));
        try {
            if (ownRepository) mkdirSync(join(dir, '.git'));
            writeFileSync(
                join(dir, 'tsconfig.json'),
                JSON.stringify({
                    compilerOptions: { strict: true, experimentalDecorators: true, noEmit: true },
                    include: ['*.ts'],
                }),
            );
            writeFileSync(join(dir, 'plain.component.ts'), plain);
            writeFileSync(join(dir, 'plain.component.spec.ts'), plain);
            writeFileSync(join(dir, 'fast.component.ts'), onPush);
            const eslint = new ESLint({
                cwd: dir,
                overrideConfigFile: true,
                overrideConfig: createAngularConfig({ prefix: 'app', tsconfigRootDir: dir }),
            });
            const found = {};
            for (const result of await eslint.lintFiles(['.'])) {
                found[result.filePath.slice(dir.length + 1)] = result.messages.filter(
                    m => m.ruleId === RULE,
                );
            }
            return found;
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    }

    it('fails a component without OnPush in an in-tree package', async () => {
        const found = await lint({ ownRepository: false });
        assert.equal(found['plain.component.ts'].length, 1);
        assert.equal(found['plain.component.ts'][0].severity, 2);
    });

    it('passes an OnPush component', async () => {
        const found = await lint({ ownRepository: false });
        assert.deepEqual(found['fast.component.ts'], []);
    });

    it('leaves spec test hosts alone', async () => {
        const found = await lint({ ownRepository: false });
        assert.deepEqual(found['plain.component.spec.ts'], []);
    });

    it('only warns in a package that is its own repository', async () => {
        const found = await lint({ ownRepository: true });
        assert.equal(found['plain.component.ts'].length, 1);
        assert.equal(found['plain.component.ts'][0].severity, 1);
    });
});
