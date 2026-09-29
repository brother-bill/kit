import type { PillTreeNode } from '../lib-pill-tree/lib-pill-tree.types';

/**
 * Node helpers shared by `lib-pill-tree-panel` and `lib-tree-select-inline`.
 *
 * The two trees store a node's expansion differently — the pill tree as a
 * writable signal, the inline tree as a plain boolean — and both two-way bind
 * it to the Aria `TreeItem`'s `expanded` model. So the helpers are generic
 * over that storage `E`, and each caller passes the factory that makes one.
 */

/** A tree node whose expansion is stored as `E`. */
export interface ExpandableTreeNode<E> extends Omit<PillTreeNode, 'expanded' | 'children'> {
    expanded: E;
    children?: ExpandableTreeNode<E>[];
}

/** Makes a node's expansion state from its initial value. */
export type ExpandedFactory<E> = (expanded: boolean) => E;

/** Anything with a value and, optionally, children of the same shape. */
interface ValueNode<N> {
    value: string;
    children?: readonly N[];
}

/** Copy options into internal nodes, each with its own expansion state. */
export function createInternalNodes<E>(
    options: readonly PillTreeNode[],
    expanded: ExpandedFactory<E>,
): ExpandableTreeNode<E>[] {
    return options.map(opt => ({
        ...opt,
        expanded: expanded(opt.expanded ?? false),
        children: opt.children ? createInternalNodes(opt.children, expanded) : undefined,
    }));
}

/**
 * Keep the nodes whose label contains `query` (already lower-cased), plus
 * every ancestor of one. A kept parent gets a fresh, expanded state and only
 * its matching children, so the match is visible without touching the
 * unfiltered node's own expansion.
 */
export function filterNodesRecursive<E>(
    nodes: readonly ExpandableTreeNode<E>[],
    query: string,
    expanded: ExpandedFactory<E>,
): ExpandableTreeNode<E>[] {
    const filtered: ExpandableTreeNode<E>[] = [];

    for (const node of nodes) {
        const matchesQuery = node.label.toLowerCase().includes(query);
        const filteredChildren = node.children
            ? filterNodesRecursive(node.children, query, expanded)
            : undefined;

        if (matchesQuery || (filteredChildren && filteredChildren.length > 0)) {
            if (filteredChildren && filteredChildren.length > 0) {
                filtered.push({
                    ...node,
                    expanded: expanded(true),
                    children: filteredChildren,
                });
            } else {
                filtered.push(node);
            }
        }
    }

    return filtered;
}

/**
 * The nodes a search box shows: all of them for a blank query, otherwise
 * {@link filterNodesRecursive} on the trimmed, case-insensitive query. Returns
 * `nodes` itself when there is nothing to filter.
 */
export function filterTreeNodes<E>(
    nodes: ExpandableTreeNode<E>[],
    searchQuery: string,
    expanded: ExpandedFactory<E>,
): ExpandableTreeNode<E>[] {
    const query = searchQuery.toLowerCase().trim();
    if (!query) return nodes;
    return filterNodesRecursive(nodes, query, expanded);
}

/** The first node, depth-first, whose value is `value`. */
export function findTreeNode<N extends ValueNode<N>>(
    nodes: readonly N[],
    value: string,
): N | undefined {
    for (const node of nodes) {
        if (node.value === value) return node;
        if (node.children) {
            const found = findTreeNode(node.children, value);
            if (found) return found;
        }
    }
    return undefined;
}

/** The node that has `childValue` as a direct child; undefined for a root or an unknown value. */
export function findParentTreeNode<N extends ValueNode<N>>(
    nodes: readonly N[],
    childValue: string,
): N | undefined {
    for (const node of nodes) {
        if (node.children?.some(child => child.value === childValue)) {
            return node;
        }
        if (node.children) {
            const found = findParentTreeNode(node.children, childValue);
            if (found) return found;
        }
    }
    return undefined;
}

/** Whether the node with `value` has children; false for a leaf or an unknown value. */
export function isParentTreeNode<N extends ValueNode<N>>(
    nodes: readonly N[],
    value: string,
): boolean {
    return !!findTreeNode(nodes, value)?.children?.length;
}
