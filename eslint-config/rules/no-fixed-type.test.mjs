/**
 * `ngx-ui/no-fixed-type`, the shared base's wiring of it, and the allowlist
 * script. Run: `pnpm run test:eslint-plugin`.
 */
import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import noFixedType, { checkFixedType, fixedUnit, shorthandSize } from './no-fixed-type.mjs';
import { plainTextParser } from '../lib/css.mjs';
import plugin from '../index.mjs';
import { FIXED_TYPE_ALLOWLIST, fixedTypeConfig } from '../../eslint.angular-base.config.mjs';
import { nextAllowlist } from '../../scripts/fixed-type-allowlist.mjs';

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const root = '/pkg';
const sheet = `${root}/src/app/x/x.component.scss`;
const component = `${root}/src/app/x/x.component.ts`;
const at = (allow = {}) => [{ root, allow }];

describe('fixedUnit', () => {
    for (const value of ['12px', '10pt', '0.5in', 'calc(12px * 2)', '1.5PX']) {
        it(`${value} is fixed`, () => assert.ok(fixedUnit(value)));
    }
    for (const value of [
        '0.75rem',
        '1em',
        '90%',
        'var(--font-size-sm)',
        'var(--x, 12px)',
        'max(14px, 0.875rem)',
        'calc(1rem + 2px)',
        'calc(24px * var(--ui-font-scale, 1))',
        'inherit',
        'small',
        'x-large',
        'xx-small',
        'larger',
        '0',
        '0px',
        '2vw',
        'x',
    ]) {
        it(`${value} is not`, () => assert.equal(fixedUnit(value), null));
    }
});

describe('shorthandSize', () => {
    it('finds the size before the line height', () =>
        assert.equal(shorthandSize('600 12px/1.4 sans-serif'), '12px'));
    it('skips a unitless weight', () =>
        assert.equal(shorthandSize('700 1rem var(--font)'), '1rem'));
    it('reads a function', () =>
        assert.equal(shorthandSize('italic calc(1rem + 2px)/1 x'), 'calc(1rem + 2px)'));
    it('has none for a keyword', () => assert.equal(shorthandSize('inherit'), null));
    it('ignores a px line height under a rem size', () =>
        assert.equal(fixedUnit(shorthandSize('1rem/20px x')), null));
});

describe('checkFixedType', () => {
    it('reads nesting, media blocks and comments', () => {
        const found = checkFixedType(`
            // .old { font-size: 9px; }
            /* .older { font-size: 8px; } */
            .card {
                font-size: 1rem;
                &__title { font-size: 18px; }
                @media (min-width: 40em) { font: 600 20px/1.2 x; }
            }
            :host { --badge-font-size: 11px; --badge-size: 11px; }
        `);
        assert.deepEqual(
            found.map(f => `${f.prop}: ${f.value}`),
            ['font-size: 18px', 'font: 600 20px/1.2 x', '--badge-font-size: 11px'],
        );
    });
    it('skips interpolation and Sass variables', () => {
        assert.deepEqual(checkFixedType('.a { $s: 12px; font-size: #{$s}; font-size: $s; }'), []);
    });
});

new RuleTester({ languageOptions: { parser: plainTextParser } }).run(
    'no-fixed-type (stylesheets)',
    noFixedType,
    {
        valid: [
            { code: '.a { font-size: var(--font-size-sm); }', filename: sheet, options: at() },
            {
                code: '.a { font-size: 0.875rem; line-height: 20px; height: 40px; }',
                filename: sheet,
                options: at(),
            },
            // Allowlisted at its exact count.
            {
                code: '.a { font-size: 12px; } .b { font: 10px x; }',
                filename: sheet,
                options: at({ 'src/app/x/x.component.scss': 2 }),
            },
            {
                code: '.a { font-size: 12px; }',
                filename: `${root}/public/site.css`,
                options: at({ 'public/site.css': 1 }),
            },
        ],
        invalid: [
            {
                code: '.a {\n    font-size: 12px;\n}',
                filename: sheet,
                options: at(),
                errors: [
                    {
                        messageId: 'fixedType',
                        line: 2,
                        column: 5,
                        data: { prop: 'font-size', value: '12px', unit: 'px' },
                    },
                ],
            },
            {
                code: '.a { font: bold 14px/1 x; }',
                filename: sheet,
                options: at(),
                errors: [{ messageId: 'fixedType' }],
            },
            {
                code: '.a { font-size: 9pt; }',
                filename: `${root}/src/print.css`,
                options: at(),
                errors: [{ messageId: 'fixedType' }],
            },
            // Over its count: every violation is reported.
            {
                code: '.a { font-size: 12px; } .b { font-size: 13px; }',
                filename: sheet,
                options: at({ 'src/app/x/x.component.scss': 1 }),
                errors: [{ messageId: 'fixedType' }, { messageId: 'fixedType' }],
            },
            // Under its count: the allowlist must shrink.
            {
                code: '.a { font-size: 0.75rem; }',
                filename: sheet,
                options: at({ 'src/app/x/x.component.scss': 2 }),
                errors: [
                    {
                        messageId: 'staleAllowance',
                        line: 1,
                        data: { path: 'src/app/x/x.component.scss', allowed: '2', found: '0' },
                    },
                ],
            },
        ],
    },
);

const decorated = styles => `
import { Component } from '@angular/core';
@Component({ selector: 'app-x', template: '<p>x</p>', styles: ${styles} })
export class X {}
`;

new RuleTester({ languageOptions: { parser: tseslint.parser } }).run(
    'no-fixed-type (inline styles)',
    noFixedType,
    {
        valid: [
            {
                code: decorated('`:host { font-size: var(--font-size-md); }`'),
                filename: component,
                options: at(),
            },
            // Only a decorator's `styles` is CSS.
            {
                code: "const styles = '.a { font-size: 12px; }';",
                filename: component,
                options: at(),
            },
            {
                code: decorated("`.a { font-size: ${'12px'}; }`"),
                filename: component,
                options: at(),
            },
            {
                code: decorated('`.a { font-size: 12px; }`'),
                filename: component,
                options: at({ 'src/app/x/x.component.ts': 1 }),
            },
        ],
        invalid: [
            {
                code: decorated('`\n    .a { font-size: 12px; }`'),
                filename: component,
                options: at(),
                errors: [{ messageId: 'fixedType', line: 4, column: 10 }],
            },
            {
                code: decorated("['.a { font-size: 1rem; }', `.b { font: 11px x; }`]"),
                filename: component,
                options: at(),
                errors: [{ messageId: 'fixedType' }],
            },
            {
                code: decorated('`.a { font-size: 1rem; }`'),
                filename: component,
                options: at({ 'src/app/x/x.component.ts': 1 }),
                errors: [{ messageId: 'staleAllowance' }],
            },
        ],
    },
);

describe('the plugin', () => {
    it('exports the rule as ngx-ui/no-fixed-type', () =>
        assert.equal(plugin.rules['no-fixed-type'], noFixedType));
});

describe('fixedTypeConfig (eslint.angular-base.config.mjs)', () => {
    const dirs = [];
    after(() => dirs.forEach(d => rmSync(d, { recursive: true, force: true })));
    const pkg = ({ git = false, allowlist } = {}) => {
        const dir = mkdtempSync(join(tmpdir(), 'no-fixed-type-'));
        dirs.push(dir);
        if (git) writeFileSync(join(dir, '.git'), 'gitdir: ../../.git/modules/x\n');
        if (allowlist) writeFileSync(join(dir, FIXED_TYPE_ALLOWLIST), JSON.stringify(allowlist));
        return dir;
    };
    const ruleOf = dir => fixedTypeConfig(dir).find(c => c.rules)?.rules['ngx-ui/no-fixed-type'];

    it('is an error in a package of this repository, with no allowance by default', () => {
        const dir = pkg();
        assert.deepEqual(ruleOf(dir), ['error', { root: dir, allow: {} }]);
    });
    it('reads the package allowlist', () => {
        const dir = pkg({ allowlist: { 'src/a.scss': 3 } });
        assert.deepEqual(ruleOf(dir), ['error', { root: dir, allow: { 'src/a.scss': 3 } }]);
    });
    it('warns in a package that is its own repository until it commits an allowlist', () => {
        assert.equal(ruleOf(pkg({ git: true }))[0], 'warn');
        const standalone = pkg();
        mkdirSync(join(standalone, '.git'));
        assert.equal(ruleOf(standalone)[0], 'warn');
    });
    it('is an error in that package once it has one, even an empty one', () => {
        assert.equal(ruleOf(pkg({ git: true, allowlist: {} }))[0], 'error');
    });
    it('lints stylesheets as plain text and covers inline styles', () => {
        const [parse, rules] = fixedTypeConfig(pkg());
        assert.deepEqual(parse.files, ['**/*.scss', '**/*.css']);
        assert.equal(parse.languageOptions.parser, plainTextParser);
        assert.deepEqual(rules.files, ['**/*.ts', '**/*.scss', '**/*.css']);
    });
});

describe('nextAllowlist (scripts/fixed-type-allowlist.mjs)', () => {
    it('seeds every count when there is no allowlist', () => {
        assert.deepEqual(nextAllowlist(null, { 'a.scss': 2 }), { next: { 'a.scss': 2 } });
        assert.deepEqual(nextAllowlist(null, {}), { next: {} });
    });
    it('lowers counts and drops entries at 0', () => {
        assert.deepEqual(nextAllowlist({ 'a.scss': 3, 'b.scss': 1 }, { 'a.scss': 2 }), {
            next: { 'a.scss': 2 },
        });
    });
    it('refuses to grow a count or add a file', () => {
        assert.deepEqual(nextAllowlist({ 'a.scss': 1 }, { 'a.scss': 2, 'b.scss': 1 }), {
            grown: ['a.scss: 2 (allowlisted: 1)', 'b.scss: 1 (allowlisted: 0)'],
        });
    });
});
