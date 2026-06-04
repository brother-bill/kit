import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibPillTreePanelComponent } from './lib-pill-tree-panel.component';
import { LibPillTreeTriggerDirective } from './lib-pill-tree-trigger.directive';
import { LibBtnDirective } from '../lib-button/lib-btn.directive';
import type { PillTreeNode } from './lib-pill-tree.types';

/**
 * Hierarchical tree-select pill. The headless `lib-pill-tree-panel` renders only
 * the popup (with an optional search box and cascading checkboxes); a
 * `button[libPillTreeTrigger]` opens it and is anchored via `[triggerElement]`.
 * The panel is absolutely positioned, so the trigger sits in a `position: relative`
 * wrapper. The trigger directive supplies its own `aria-label` from the label +
 * current selection. Tree content renders lazily on open.
 */
const options: PillTreeNode[] = [
    {
        value: 'spending',
        label: 'Spending',
        icon: 'shopping_cart',
        children: [
            { value: 'groceries', label: 'Groceries' },
            { value: 'dining', label: 'Dining out' },
            { value: 'fuel', label: 'Fuel' },
        ],
    },
    {
        value: 'bills',
        label: 'Bills',
        icon: 'receipt_long',
        children: [
            { value: 'rent', label: 'Rent' },
            { value: 'utilities', label: 'Utilities' },
        ],
    },
    { value: 'income', label: 'Income', icon: 'payments' },
];

const meta: Meta<LibPillTreePanelComponent> = {
    title: 'Base/Pill Tree',
    component: LibPillTreePanelComponent,
    tags: ['autodocs'],
    decorators: [
        moduleMetadata({
            imports: [LibPillTreePanelComponent, LibPillTreeTriggerDirective, LibBtnDirective],
        }),
    ],
    argTypes: {
        options: { control: 'object', description: 'Hierarchical option tree' },
        label: { control: 'text', description: 'Label shown when nothing is selected' },
        multi: { control: 'boolean', description: 'Multi-select with cascading checkboxes' },
        searchable: { control: 'boolean', description: 'Show the search input' },
        disabled: { control: 'boolean' },
    },
    args: {
        options,
        label: 'Category',
        multi: true,
        searchable: true,
        disabled: false,
    },
    render: (args) => ({
        props: args,
        template: `
            <div style="position: relative; display: inline-block;">
                <button
                    #trigger
                    libBtn="neutral"
                    appearance="outlined"
                    libPillTreeTrigger
                    [tree]="tree">
                    {{ tree.displayValue() }}
                </button>
                <lib-pill-tree-panel
                    #tree
                    [triggerElement]="trigger"
                    [options]="options"
                    [label]="label"
                    [multi]="multi"
                    [searchable]="searchable"
                    [disabled]="disabled" />
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibPillTreePanelComponent>;

export const MultiSelect: Story = {};

export const SingleSelect: Story = {
    args: { multi: false, searchable: false, label: 'Choose one' },
};

export const Disabled: Story = { args: { disabled: true } };
