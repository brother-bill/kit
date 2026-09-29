import { isSignal, signal, type WritableSignal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import type { PillTreeNode } from '../lib-pill-tree/lib-pill-tree.types';
import {
    createInternalNodes,
    filterNodesRecursive,
    filterTreeNodes,
    findParentTreeNode,
    findTreeNode,
    isParentTreeNode,
    type ExpandableTreeNode,
} from './tree-nodes';

const OPTIONS: PillTreeNode[] = [
    {
        value: 'food',
        label: 'Food',
        icon: 'restaurant',
        expanded: true,
        children: [
            { value: 'groceries', label: 'Groceries' },
            { value: 'dining', label: 'Dining Out', disabled: true },
        ],
    },
    {
        value: 'travel',
        label: 'Travel',
        children: [
            {
                value: 'transport',
                label: 'Transport',
                children: [{ value: 'rail', label: 'Rail' }],
            },
        ],
    },
    { value: 'misc', label: 'Misc' },
];

const flag = (expanded: boolean): boolean => expanded;
const sig = (expanded: boolean): WritableSignal<boolean> => signal(expanded);

describe('tree-nodes', () => {
    describe('createInternalNodes', () => {
        it('copies every field and stores expansion as a plain boolean', () => {
            const nodes = createInternalNodes(OPTIONS, flag);

            expect(nodes[0]).toMatchObject({ value: 'food', label: 'Food', icon: 'restaurant' });
            expect(nodes[0].expanded).toBe(true);
            expect(nodes[1].expanded).toBe(false);
            expect(nodes[0].children?.[1]).toMatchObject({ value: 'dining', disabled: true });
            expect(nodes[0].children?.[1].expanded).toBe(false);
            expect(nodes[2].children).toBeUndefined();
        });

        it('gives every node its own signal when the factory makes signals', () => {
            const nodes = createInternalNodes(OPTIONS, sig);

            expect(isSignal(nodes[0].expanded)).toBe(true);
            expect(nodes[0].expanded()).toBe(true);
            expect(nodes[1].expanded()).toBe(false);
            expect(nodes[1].children?.[0].expanded).not.toBe(nodes[1].expanded);

            nodes[1].expanded.set(true);
            expect(nodes[1].children?.[0].expanded()).toBe(false);
        });

        it('does not mutate the options', () => {
            const before = structuredClone(OPTIONS);
            createInternalNodes(OPTIONS, sig);
            expect(OPTIONS).toEqual(before);
        });
    });

    describe('filterNodesRecursive', () => {
        it('keeps a matching leaf and every ancestor, expanded, with only matching children', () => {
            const nodes = createInternalNodes(OPTIONS, flag);
            const filtered = filterNodesRecursive(nodes, 'rail', flag);

            expect(filtered.map(n => n.value)).toEqual(['travel']);
            expect(filtered[0].expanded).toBe(true);
            expect(filtered[0].children?.map(n => n.value)).toEqual(['transport']);
            expect(filtered[0].children?.[0].expanded).toBe(true);
            expect(filtered[0].children?.[0].children?.map(n => n.value)).toEqual(['rail']);
        });

        it('keeps a matching parent as-is, with all its children, when none of them match', () => {
            const nodes = createInternalNodes(OPTIONS, flag);
            const filtered = filterNodesRecursive(nodes, 'food', flag);

            expect(filtered).toEqual([nodes[0]]);
            expect(filtered[0]).toBe(nodes[0]);
        });

        it('expands a kept parent with a fresh state, leaving the original untouched', () => {
            const nodes = createInternalNodes(OPTIONS, sig);
            const filtered = filterNodesRecursive(nodes, 'rail', sig);

            expect(filtered[0].expanded()).toBe(true);
            expect(filtered[0].expanded).not.toBe(nodes[1].expanded);
            expect(nodes[1].expanded()).toBe(false);
        });

        it('returns nothing when no label matches', () => {
            const nodes = createInternalNodes(OPTIONS, flag);
            expect(filterNodesRecursive(nodes, 'zzz', flag)).toEqual([]);
        });
    });

    describe('filterTreeNodes', () => {
        it('returns the same array for a blank or whitespace query', () => {
            const nodes = createInternalNodes(OPTIONS, flag);
            expect(filterTreeNodes(nodes, '', flag)).toBe(nodes);
            expect(filterTreeNodes(nodes, '   ', flag)).toBe(nodes);
        });

        it('trims and ignores case', () => {
            const nodes = createInternalNodes(OPTIONS, flag);
            const filtered = filterTreeNodes(nodes, '  DINING ', flag);

            expect(filtered.map(n => n.value)).toEqual(['food']);
            expect(filtered[0].children?.map(n => n.value)).toEqual(['dining']);
        });
    });

    describe('lookup', () => {
        const nodes: ExpandableTreeNode<boolean>[] = createInternalNodes(OPTIONS, flag);

        it('finds a node at any depth, in options or internal nodes', () => {
            expect(findTreeNode(nodes, 'rail')?.label).toBe('Rail');
            expect(findTreeNode(OPTIONS, 'rail')?.label).toBe('Rail');
            expect(findTreeNode(nodes, 'food')).toBe(nodes[0]);
            expect(findTreeNode(nodes, 'nope')).toBeUndefined();
        });

        it('finds the direct parent of a value', () => {
            expect(findParentTreeNode(OPTIONS, 'groceries')?.value).toBe('food');
            expect(findParentTreeNode(OPTIONS, 'rail')?.value).toBe('transport');
            expect(findParentTreeNode(OPTIONS, 'food')).toBeUndefined();
            expect(findParentTreeNode(OPTIONS, 'nope')).toBeUndefined();
        });

        it('tells parents from leaves and unknown values', () => {
            expect(isParentTreeNode(nodes, 'travel')).toBe(true);
            expect(isParentTreeNode(nodes, 'transport')).toBe(true);
            expect(isParentTreeNode(nodes, 'rail')).toBe(false);
            expect(isParentTreeNode(nodes, 'misc')).toBe(false);
            expect(isParentTreeNode(nodes, 'nope')).toBe(false);
            expect(isParentTreeNode([{ value: 'empty', children: [] }], 'empty')).toBe(false);
        });
    });
});
