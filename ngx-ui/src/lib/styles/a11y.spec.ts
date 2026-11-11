import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The one visually-hidden utility (audit LIB-09). Before it, 25 stylesheets
 * each declared their own `.sr-only` or `.visually-hidden`, the copies
 * drifted, and a component-scoped copy did nothing in a component that forgot
 * it. These are SCSS sources, so the spec pins them, as game-states.spec does;
 * `scripts/lint-sr-only.mjs` keeps every other file from declaring the class.
 */
const read = (file: string) => readFileSync(join(__dirname, file), 'utf8');
const A11Y = read('_a11y.scss');
const COMPONENTS = read('_components.scss');
const INDEX = read('index.scss');
const LOOKS = { material: read('themes/_material.scss'), retro: read('themes/_retro.scss') };
const PACKAGE = JSON.parse(read('../../../package.json')) as {
    exports: Partial<Record<string, { sass?: string }>>;
};

const body = (source: string, opener: RegExp): string => {
    const start = source.search(opener);
    expect(start, `expected ${opener} in the source`).toBeGreaterThanOrEqual(0);
    let depth = 0;
    for (let i = source.indexOf('{', start); i < source.length; i++) {
        if (source[i] === '{') depth++;
        if (source[i] === '}' && --depth === 0) return source.slice(start, i + 1);
    }
    throw new Error(`unbalanced block after ${opener}`);
};

describe('the visually-hidden utility', () => {
    const mixin = body(A11Y, /@mixin sr-only\(/);

    it('hides with the full clip pattern, which keeps the text in the accessibility tree', () => {
        for (const declaration of [
            'position: absolute',
            'width: 1px',
            'height: 1px',
            'margin: -1px',
            'padding: 0',
            'overflow: hidden',
            'clip: rect(0, 0, 0, 0)',
            'clip-path: inset(50%)',
            'white-space: nowrap',
            'border: 0',
        ]) {
            expect(mixin).toContain(`${declaration} $flag;`);
        }
    });

    it('never uses a hiding that also silences screen readers', () => {
        expect(mixin).not.toMatch(
            /display:\s*none|visibility:\s*hidden|width:\s*0\b|height:\s*0\b/,
        );
    });

    it('declares the one class and both names the apps grew, with !important so a component rule cannot un-hide it', () => {
        const utilities = body(A11Y, /@mixin sr-only-utilities\(/);
        expect(utilities).toMatch(
            /\.lib-sr-only,\s*\.sr-only,\s*\.visually-hidden\s*\{\s*@include sr-only\(\$important: true\);/,
        );
        expect(mixin).toMatch(/@if \$important \{\s*\$flag: !important;/);
    });

    it('is emitted by both looks at root scope, so it holds before a look class is set and in overlays', () => {
        for (const [look, source] of Object.entries(LOOKS)) {
            expect(source, look).toContain("@use '../a11y';");
            const lookMixin = body(source, /@mixin look\(/);
            expect(lookMixin, look).toContain('@include a11y.sr-only-utilities();');
            for (const scoped of lookMixin.matchAll(/html\.look-[\w.-]+\s*\{/g)) {
                expect(body(lookMixin.slice(scoped.index), /html\.look-/), look).not.toContain(
                    'sr-only-utilities',
                );
            }
        }
    });

    it('is not also declared in the look-scoped component layer', () => {
        expect(COMPONENTS).not.toMatch(/\.(sr-only|visually-hidden)\s*\{/);
    });

    it('ships through @singularity/ngx-ui/styles and on its own, for an app without a look', () => {
        expect(INDEX).toContain("@forward 'a11y';");
        expect(PACKAGE.exports['./styles/a11y']?.sass).toBe('./src/lib/styles/_a11y.scss');
    });
});
