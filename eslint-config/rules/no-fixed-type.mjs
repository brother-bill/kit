/**
 * ESLint Rule: no-fixed-type
 *
 * Type is sized in `rem` or a type token, never in an absolute unit
 * (guidelines/frontend/responsive.md, "Type scales with the user"). A
 * `font-size: 14px` label stays 14px for a user who raised their browser's
 * default font, and ignores `--lib-ui-scale`: the WCAG 2.2 SC 1.4.4 failure
 * this repo's sweeps removed from tt-budget, client-time and tt-marketing in
 * 2026-09, and which crept back wherever nothing looked (2026-11-01 audit:
 * 167 bare px font-sizes in pmd-online).
 *
 * Reported, in a component's `styles` (inline in a `.ts`) and any `.scss` or
 * `.css` file, when the size is BARE: an absolute length (px, pt, pc, in,
 * cm, mm, Q) with no relative term (rem, em, %, ch, ex, lh, var(), …) beside
 * it. So `max(14px, 0.875rem)` (the library's px floor on a rem box) and
 * `var(--x, 12px)` pass; `12px`, `10pt` and `calc(12px * 2)` do not.
 *
 * - `font-size`, and any custom property named `--…font-size`.
 * - `font` shorthand: its size token (the first length, before any `/`).
 *
 * Existing violations sit in a COUNTED allowlist, per file, that only
 * shrinks (option `allow`, filled by `createAngularConfig` from the
 * package's `fixed-type-allowlist.json`). A file at or under its count
 * passes; over it, every violation is reported; under it, the rule reports
 * once until the count is lowered, so a fix never leaves headroom for the
 * next px. Never add an entry for new code.
 *
 * @example
 * // Reported
 * .label { font-size: 12px; }
 * .title { font: 600 18px/1.2 var(--font-display); }
 *
 * // Preferred
 * .label { font-size: var(--font-size-sm); }
 * .title { font: 600 1.125rem/1.2 var(--font-display); }
 */

import { relative, sep } from 'node:path';
import { parseCssRules, splitTopLevel, styleNodes, templateText } from '../lib/css.mjs';

const ABSOLUTE_UNIT = /(?<![\w.-])(?:\d*\.)?\d+(px|pt|pc|in|cm|mm|q)(?![\w-])/i;
/** A relative length, a percentage, a custom property or a keyword size. */
const RELATIVE =
    /(?:\d|\))(?:r?em|%|r?ex|r?ch|r?cap|r?ic|r?lh)(?![\w-])|var\(|(?<![\w-])(?:inherit|initial|unset|revert|smaller|larger|x*-?small|medium|x*-?large|math)(?![\w-])/i;
const ZERO = /^[-+]?0*\.?0+[a-z]*$/i;

/** The unit that makes `value` fixed type, or null. */
export function fixedUnit(value) {
    const v = value.trim();
    if (ZERO.test(v) || RELATIVE.test(v)) return null;
    return ABSOLUTE_UNIT.exec(v)?.[1].toLowerCase() ?? null;
}

/** The size token of a `font` shorthand: its first length, before any `/`. */
export function shorthandSize(value) {
    for (const token of splitTopLevel(value.trim(), ' ')) {
        const size = token.split('/')[0];
        if (/^(?:\d*\.)?\d+[a-z%]+$/i.test(size) || /^(?:calc|min|max|clamp|var)\(/i.test(size))
            return size;
    }
    return null;
}

/**
 * Every fixed type size in one stylesheet's text, in source order.
 * @returns {{ index: number, prop: string, value: string, unit: string }[]}
 */
export function checkFixedType(source) {
    const problems = [];
    for (const rule of parseCssRules(source)) {
        for (const { prop, value, index } of rule.decls) {
            let size = null;
            if (prop === 'font-size' || (prop.startsWith('--') && prop.endsWith('font-size')))
                size = value;
            else if (prop === 'font') size = shorthandSize(value);
            const unit = size === null ? null : fixedUnit(size);
            if (unit) problems.push({ index, prop, value, unit });
        }
    }
    // A block nested in a rule (`@media`) adds to that rule: put them in source order.
    return problems.sort((a, b) => a.index - b.index);
}

/** The package-relative, `/`-separated path the allowlist is keyed by. */
function packagePath(context) {
    const root = context.options[0]?.root ?? context.cwd;
    return relative(root, context.physicalFilename ?? context.filename)
        .split(sep)
        .join('/');
}

/** @type {import('eslint').Rule.RuleModule} */
export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                'Size type in rem or a type token, never an absolute unit (WCAG 2.2 SC 1.4.4)',
            category: 'Accessibility',
            recommended: true,
        },
        schema: [
            {
                type: 'object',
                properties: {
                    root: { type: 'string' },
                    allow: {
                        type: 'object',
                        additionalProperties: { type: 'integer', minimum: 1 },
                    },
                },
                additionalProperties: false,
            },
        ],
        messages: {
            fixedType:
                "`{{prop}}: {{value}}` is fixed type: {{unit}} ignores the user's default font size and " +
                '--lib-ui-scale (WCAG 2.2 SC 1.4.4). Use a type token (--font-size-*, --button-font-size, ' +
                '--input-font-size) or rem (px / 16). See guidelines/frontend/responsive.md.',
            staleAllowance:
                '{{path}} is allowlisted for {{allowed}} fixed type size(s) but has {{found}}. The allowlist ' +
                "only shrinks: lower its count to {{found}} (or delete the entry at 0) in this package's " +
                'fixed-type-allowlist.json.',
        },
    },

    create(context) {
        const sourceCode = context.sourceCode;
        const path = packagePath(context);
        const problems = [];
        const collect = (css, base) => {
            for (const p of checkFixedType(css)) {
                problems.push({
                    loc: sourceCode.getLocFromIndex(base + p.index),
                    messageId: 'fixedType',
                    data: { prop: p.prop, value: p.value, unit: p.unit },
                });
            }
        };
        const done = () => {
            const allowed = context.options[0]?.allow?.[path] ?? 0;
            if (problems.length > allowed) {
                for (const p of problems) context.report(p);
            } else if (problems.length < allowed) {
                context.report({
                    loc: { line: 1, column: 0 },
                    messageId: 'staleAllowance',
                    data: { path, allowed: String(allowed), found: String(problems.length) },
                });
            }
        };

        if (/\.(?:s?css)$/.test(path)) {
            return {
                Program() {
                    collect(sourceCode.text, 0);
                },
                'Program:exit': done,
            };
        }
        return {
            'Decorator Property'(node) {
                const key = node.key.type === 'Identifier' ? node.key.name : node.key.value;
                if (key !== 'styles') return;
                for (const style of styleNodes(node.value)) {
                    const { css, base } = templateText(sourceCode, style);
                    collect(css, base);
                }
            },
            'Program:exit': done,
        };
    },
};
