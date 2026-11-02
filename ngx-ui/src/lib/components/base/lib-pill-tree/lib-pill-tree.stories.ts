import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibPillTreePanelComponent } from './lib-pill-tree-panel.component';
import { LibPillTreeTriggerDirective } from './lib-pill-tree-trigger.directive';
import { LibBtnDirective } from '../lib-button/lib-btn.directive';
import type { PillTreeNode } from './lib-pill-tree.types';
import { LibPanelStepDirective } from '../lib-panel-stack/lib-panel-stack.component';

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

/**
 * Keyboard contract for the open filter panel (refactor-2026-07 bug A):
 * opening moves focus into the panel (search input first); Tab stays
 * trapped inside the panel; the tree is a single roving tab stop (the
 * checkboxes are not focusable); Escape closes and restores the trigger.
 */
/**
 * A long tree inside the height-capped popup must scroll in `.tree-body`
 * (search pinned above, footer pinned below and always visible) — regression
 * for the panel-stack wrapper swallowing the popup's `max-height` bound,
 * which left the list clipped with no scrollbar and the footer hidden.
 */
export const ScrollableLongListWithFooter: Story = {
    args: {
        options: Array.from({ length: 30 }, (_v, i) => ({
            value: `item-${i}`,
            label: `Category ${i + 1}`,
        })),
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
                    [searchable]="searchable">
                    <div pillTreeFooter>
                        <button type="button" class="pill-tree-footer-btn">Add category</button>
                    </div>
                </lib-pill-tree-panel>
            </div>
        `,
    }),
    play: async ({ canvasElement }) => {
        const { expect, userEvent, waitFor } = await import('storybook/test');
        const trigger = canvasElement.querySelector<HTMLButtonElement>('button')!;
        await userEvent.click(trigger);

        await waitFor(
            () =>
                expect(
                    document.querySelector('.cdk-overlay-container .lib-pill-tree-popup.is-open'),
                ).toBeTruthy(),
            { timeout: 3000 },
        );
        const popup = document.querySelector<HTMLElement>(
            '.cdk-overlay-container .lib-pill-tree-popup.is-open',
        )!;
        const body = popup.querySelector<HTMLElement>('.tree-body')!;
        const footer = popup.querySelector<HTMLElement>('[pillTreeFooter]')!;

        // The popup respects its max-height (24rem, at whatever the root
        // font is: VRT runs at UI scale 1 and 1.25)…
        const popupRect = popup.getBoundingClientRect();
        const rootPx = parseFloat(getComputedStyle(document.documentElement).fontSize);
        await expect(popupRect.height).toBeLessThanOrEqual(24 * rootPx + 1);

        // …so the long list overflows INSIDE the tree body, which scrolls.
        await expect(body.scrollHeight).toBeGreaterThan(body.clientHeight);
        body.scrollTop = body.scrollHeight;
        await waitFor(() => expect(body.scrollTop).toBeGreaterThan(0), { timeout: 3000 });

        // The footer stays pinned within the popup, never clipped below it.
        const footerRect = footer.getBoundingClientRect();
        await expect(footerRect.height).toBeGreaterThan(0);
        await expect(footerRect.bottom).toBeLessThanOrEqual(popupRect.bottom + 1);
    },
};

export const KeyboardTrapAndEscape: Story = {
    play: async ({ canvasElement }) => {
        const { expect, userEvent, waitFor } = await import('storybook/test');
        const trigger = canvasElement.querySelector<HTMLButtonElement>('button')!;

        await userEvent.click(trigger);

        // The panel lives in the CDK overlay container while open.
        await waitFor(
            async () => {
                const search = document.querySelector<HTMLInputElement>(
                    '.cdk-overlay-container .lib-pill-tree-popup input',
                );
                await expect(search).toBeTruthy();
                await expect(document.activeElement).toBe(search);
            },
            { timeout: 3000 },
        );

        const popup = document.querySelector<HTMLElement>(
            '.cdk-overlay-container .lib-pill-tree-popup',
        )!;

        // Decorative selection indicators contain no controls or tab stops.
        await expect(popup.querySelector('input[type="checkbox"]')).toBeNull();
        const indicators = popup.querySelectorAll<HTMLElement>('.tree-selection-indicator');
        await expect(indicators.length).toBeGreaterThan(0);
        for (const indicator of indicators) {
            await expect(indicator.getAttribute('aria-hidden')).toBe('true');
            await expect(indicator.tabIndex).toBe(-1);
            await expect(indicator.querySelector(
                'input, button, select, textarea, a[href], [tabindex], [contenteditable], [role="checkbox"]',
            )).toBeNull();
        }
        for (const group of popup.querySelectorAll('[role="group"]')) {
            await expect(group.parentElement?.getAttribute('role')).toBe('treeitem');
        }

        // Tab cycles within the panel instead of escaping/closing it.
        await userEvent.tab();
        await expect(popup.contains(document.activeElement)).toBe(true);
        await userEvent.tab();
        await expect(popup.contains(document.activeElement)).toBe(true);

        await userEvent.tab({ shift: true });
        await expect(popup.contains(document.activeElement)).toBe(true);
        await userEvent.tab({ shift: true });
        await expect(popup.contains(document.activeElement)).toBe(true);

        // Escape closes the panel and returns focus to the trigger.
        await userEvent.keyboard('{Escape}');
        await waitFor(
            async () => {
                await expect(
                    document.querySelector('.cdk-overlay-container .lib-pill-tree-popup'),
                ).toBeFalsy();
                await expect(document.activeElement).toBe(trigger);
            },
            { timeout: 3000 },
        );
    },
};

/** Exercises replaced panel contents and disabled controls without changing
 * the existing visual fixtures. Native keyboard acceptance also uses this story. */
export const KeyboardProjectedStep: Story = {
    parameters: { playGate: true, vrt: { disable: true } },
    decorators: [moduleMetadata({ imports: [LibPanelStepDirective] })],
    render: args => ({
        props: args,
        template: `
            <button #trigger libBtn="neutral" libPillTreeTrigger [tree]="tree"
                customAriaLabel="Manage categories">
                Manage categories
            </button>
            <lib-pill-tree-panel #tree [triggerElement]="trigger"
                [options]="options" [label]="label" [searchable]="true">
                <div pillTreeFooter>
                    <button type="button" (click)="tree.pushStep('manage')">Add category</button>
                </div>
                <ng-template libPanelStep="manage">
                    <input aria-label="New category name" />
                    <button type="button" disabled>Unavailable action</button>
                    <button type="button" (click)="tree.popStep()">Back to categories</button>
                </ng-template>
            </lib-pill-tree-panel>
            <!-- Styled like the trigger: a bare native button is 21px tall and
                 fails axe's target-size (WCAG 2.5.8) gate on this stack. -->
            <button type="button" libBtn="neutral">Outside target</button>
        `,
    }),
    play: async ({ canvasElement }) => {
        const { expect, userEvent, waitFor, within } = await import('storybook/test');
        const trigger = within(canvasElement).getByRole('button', { name: 'Manage categories' });
        await userEvent.click(trigger);
        // Opening schedules initial focus. Finish that lifecycle before the
        // footer replaces the root step, so it cannot steal a later Tab.
        const search = within(document.body).getByRole('searchbox');
        await waitFor(() => expect(search).toHaveFocus());
        const footer = within(document.body).getByRole('button', { name: 'Add category' });
        await userEvent.click(footer);
        const name = within(document.body).getByRole('textbox', { name: 'New category name' });
        const back = within(document.body).getByRole('button', { name: 'Back to categories' });
        await waitFor(() => expect(name).toHaveFocus());
        await userEvent.tab();
        await expect(back).toHaveFocus();
        await userEvent.tab();
        await expect(name).toHaveFocus();
        await userEvent.tab({ shift: true });
        await expect(back).toHaveFocus();
        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(footer).toHaveFocus());
        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(trigger).toHaveFocus());
        await expect(document.querySelector('.lib-pill-tree-popup.is-open')).toBeNull();
    },
};
