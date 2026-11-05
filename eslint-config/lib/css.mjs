/**
 * Just enough CSS/SCSS reading for the plugin's style rules, lifted from
 * pmd-online's `pmd/no-component-interaction-styles` (eslint-rules/ there)
 * so every Angular app and lib can lint its styles the same way.
 *
 * The parser is deliberately small: it understands the SCSS components use
 * (nesting with `&`, `@media`/`@supports`/`@include` blocks, `#{}`
 * interpolation, both comment styles) and nothing else. Offsets are kept
 * where they were, so a reported index maps straight back to the source.
 */

/** Split on commas that are not inside parentheses or brackets. */
export function splitTopLevel(text, separator = ',') {
    const parts = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (c === '(' || c === '[') depth++;
        else if (c === ')' || c === ']') depth--;
        else if (c === separator && depth === 0) {
            parts.push(text.slice(start, i));
            start = i + 1;
        }
    }
    parts.push(text.slice(start));
    return parts.map(p => p.trim()).filter(Boolean);
}

/** Blank out comments and interpolations, keeping every offset where it was. */
export function maskCss(css) {
    const out = css.split('');
    const blank = (from, to) => {
        for (let i = from; i < to && i < out.length; i++) if (out[i] !== '\n') out[i] = ' ';
    };
    let i = 0;
    while (i < css.length) {
        if (css.startsWith('/*', i)) {
            const end = css.indexOf('*/', i + 2);
            const stop = end < 0 ? css.length : end + 2;
            blank(i, stop);
            i = stop;
        } else if (css.startsWith('//', i) && css[i - 1] !== ':') {
            const end = css.indexOf('\n', i);
            const stop = end < 0 ? css.length : end;
            blank(i, stop);
            i = stop;
        } else if (css.startsWith('#{', i)) {
            let depth = 0;
            let j = i + 1;
            for (; j < css.length; j++) {
                if (css[j] === '{') depth++;
                else if (css[j] === '}' && --depth === 0) break;
            }
            blank(i, j + 1);
            out[i] = 'x'; // keep a selector/value token in its place
            i = j + 1;
        } else if (css[i] === '"' || css[i] === "'") {
            const quote = css[i];
            let j = i + 1;
            while (j < css.length && css[j] !== quote) j += css[j] === '\\' ? 2 : 1;
            i = j + 1;
        } else {
            i++;
        }
    }
    return out.join('');
}

function resolveSelectors(parents, prelude) {
    const own = splitTopLevel(prelude.replace(/\s+/g, ' '));
    if (!parents) return own;
    const out = [];
    for (const parent of parents) {
        for (const child of own) {
            out.push(child.includes('&') ? child.replace(/&/g, parent) : `${parent} ${child}`);
        }
    }
    return out;
}

/**
 * Every style rule with its resolved selectors and declarations.
 * @returns {{ selectors: string[], decls: { prop: string, value: string, important: boolean, index: number }[], index: number }[]}
 */
export function parseCssRules(source) {
    const css = maskCss(source);
    const rules = [];
    /** Stack frames: a style rule (selectors) or a transparent at-rule (null). */
    const stack = [];
    let tokenStart = 0;
    const current = () => {
        for (let i = stack.length - 1; i >= 0; i--) if (stack[i].rule) return stack[i].rule;
        return null;
    };
    const flushDeclaration = end => {
        const raw = css.slice(tokenStart, end);
        const text = raw.trim();
        const rule = current();
        if (!text || !rule || text.startsWith('@')) return;
        const colon = text.indexOf(':');
        if (colon < 0) return;
        const prop = text.slice(0, colon).trim().toLowerCase();
        let value = text.slice(colon + 1).trim();
        const important = /!\s*important\s*$/i.test(value);
        if (important) value = value.replace(/!\s*important\s*$/i, '').trim();
        const index = tokenStart + raw.indexOf(text[0]);
        rule.decls.push({ prop, value, important, index });
    };
    for (let i = 0; i < css.length; i++) {
        const c = css[i];
        if (c === '{') {
            const raw = css.slice(tokenStart, i);
            const prelude = raw.trim();
            const index = tokenStart + Math.max(0, raw.indexOf(prelude[0] ?? ''));
            if (prelude.startsWith('@')) {
                stack.push({ rule: null });
            } else {
                const parent = current();
                const rule = {
                    selectors: resolveSelectors(parent ? parent.selectors : null, prelude),
                    decls: [],
                    index,
                };
                rules.push(rule);
                stack.push({ rule });
            }
            tokenStart = i + 1;
        } else if (c === ';') {
            flushDeclaration(i);
            tokenStart = i + 1;
        } else if (c === '}') {
            flushDeclaration(i);
            stack.pop();
            tokenStart = i + 1;
        }
    }
    return rules;
}

/** Raw text of a `styles:` value with `${…}` holes blanked in place. */
export function templateText(sourceCode, node) {
    const text = sourceCode.text;
    const chars = text.slice(node.range[0] + 1, node.range[1] - 1).split('');
    const base = node.range[0] + 1;
    for (const expr of node.expressions ?? []) {
        const from = expr.range[0] - 2 - base;
        const to = expr.range[1] + 1 - base;
        for (let i = from; i < to; i++) if (chars[i] !== '\n') chars[i] = ' ';
        chars[from] = '0';
    }
    return { css: chars.join(''), base };
}

/** The string nodes of a component decorator's `styles` (one or an array). */
export function styleNodes(value) {
    if (!value) return [];
    if (value.type === 'ArrayExpression') return value.elements.flatMap(styleNodes);
    if (value.type === 'TemplateLiteral') return [value];
    if (value.type === 'Literal' && typeof value.value === 'string') return [value];
    return [];
}

/**
 * A parser that parses nothing, so ESLint can hand `.scss`/`.css` text to a
 * style rule. ESLint only needs an empty Program; the rule reads the text.
 */
export const plainTextParser = {
    meta: { name: 'ngx-ui-plain-text' },
    parseForESLint(code) {
        const lines = code.split('\n');
        return {
            ast: {
                type: 'Program',
                body: [],
                sourceType: 'module',
                tokens: [],
                comments: [],
                range: [0, code.length],
                loc: {
                    start: { line: 1, column: 0 },
                    end: { line: lines.length, column: lines[lines.length - 1].length },
                },
            },
            visitorKeys: { Program: [] },
        };
    },
};
