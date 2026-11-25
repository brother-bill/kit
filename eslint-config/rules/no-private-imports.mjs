/**
 * ESLint Rule: no-private-imports
 *
 * A package that will be published imports nothing that stays private: no
 * private library (a private API's contract, say) and no app, by package name
 * or by a path into one. A value the library needs from one of them is the
 * consuming app's to provide: an injection token, or config passed to a
 * provider. Which packages those are is the repository's to say (the
 * `publishableBoundary` option of `createAngularConfig`).
 *
 * Every way a module can name another is checked, type-only ones included (a
 * published declaration file that names a private package does not compile
 * for anyone outside): `import`, `import type`, `export … from`, `import()`,
 * `typeof import('…')`, `import x = require('…')` and `require('…')`.
 *
 * Options (filled by `publishableBoundaryConfig` in
 * lib/publishable-boundary.mjs, from the repository's boundary):
 * - `packages`: package names; the name itself and every subpath are refused.
 * - `directories`: absolute paths; a relative specifier resolving inside one
 *   is refused.
 */

import { dirname, isAbsolute, relative, resolve } from 'node:path';

/** True when `target` is `directory` or inside it. */
function inside(directory, target) {
    const path = relative(directory, target);
    return path === '' || (!path.startsWith('..') && !isAbsolute(path));
}

/** The string a module-specifier node holds, or undefined when it is computed. */
function specifierOf(node) {
    if (!node) return undefined;
    if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
    if (node.type === 'TemplateLiteral' && node.expressions.length === 0) return node.quasis[0].value.cooked;
    // `typeof import('…')`: typescript-eslint wraps the string in a literal type.
    if (node.type === 'TSLiteralType') return specifierOf(node.literal);
    return undefined;
}

/** @type {import('eslint').Rule.RuleModule} */
export default {
    meta: {
        type: 'problem',
        docs: {
            description: 'A published package imports no private package and no app.',
        },
        schema: [
            {
                type: 'object',
                properties: {
                    packages: { type: 'array', items: { type: 'string' } },
                    directories: { type: 'array', items: { type: 'string' } },
                },
                additionalProperties: false,
            },
        ],
        messages: {
            privatePackage:
                "'{{specifier}}' is private, and this package will be published. Have the consuming app provide " +
                'the value instead (an injection token, or config passed to a provider).',
            privatePath:
                "'{{specifier}}' reaches into {{target}}, which stays private, and this package will be published. " +
                'Have the consuming app provide the value instead (an injection token, or config passed to a provider).',
        },
    },

    create(context) {
        const { packages = [], directories = [] } = context.options[0] ?? {};
        const from = dirname(context.filename);
        const root = context.cwd;

        function check(sourceNode, reportNode = sourceNode) {
            const specifier = specifierOf(sourceNode);
            if (specifier === undefined) return;
            if (specifier.startsWith('.') || isAbsolute(specifier)) {
                const target = resolve(from, specifier);
                const directory = directories.find(dir => inside(dir, target));
                if (directory) {
                    context.report({
                        node: reportNode,
                        messageId: 'privatePath',
                        data: { specifier, target: relative(root, directory) || directory },
                    });
                }
                return;
            }
            if (packages.some(name => specifier === name || specifier.startsWith(`${name}/`))) {
                context.report({ node: reportNode, messageId: 'privatePackage', data: { specifier } });
            }
        }

        return {
            ImportDeclaration: node => check(node.source),
            ExportAllDeclaration: node => check(node.source),
            ExportNamedDeclaration: node => node.source && check(node.source),
            ImportExpression: node => check(node.source),
            TSImportType: node => check(node.source ?? node.argument, node),
            TSExternalModuleReference: node => check(node.expression),
            CallExpression: node => {
                if (node.callee.type === 'Identifier' && node.callee.name === 'require' && node.arguments.length === 1) {
                    check(node.arguments[0]);
                }
            },
        };
    },
};
