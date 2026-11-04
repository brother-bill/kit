/**
 * Helpers shared by the ngx-ui template rules. They read the
 * @angular-eslint/template-parser AST: an `Element` carries static
 * `attributes` (TextAttribute) and bound `inputs` (BoundAttribute). A bound
 * `[attr.aria-label]` arrives as an input named `aria-label`, so one name
 * check covers `aria-label="…"`, `[attr.aria-label]="…"` and `[aria-label]`.
 */

/** Static attribute or bound input with this name. */
export function hasAttr(node, name) {
    return (
        (node.attributes?.some(attr => attr.name === name) ?? false) ||
        (node.inputs?.some(input => input.name === name) ?? false)
    );
}

/** Any of these names, static or bound. */
export function hasAnyAttr(node, names) {
    return names.some(name => hasAttr(node, name));
}

/** The static value of an attribute, or `undefined` when absent or bound. */
export function staticAttr(node, name) {
    return node.attributes?.find(attr => attr.name === name)?.value;
}
