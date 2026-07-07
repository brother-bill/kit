import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibPanelStackComponent, LibPanelStepDirective } from './lib-panel-stack.component';
import { LibBtnDirective } from '../lib-button/lib-btn.directive';

/**
 * `lib-panel-stack` shows one step at a time and morphs the panel in place on
 * `push()`/`pop()` — the pattern for "Create new…" sub-flows inside a popup,
 * instead of stacking a second overlay over the first. Escape backs out one
 * step before it can reach (and dismiss) the hosting popup/dialog.
 */
const meta: Meta<LibPanelStackComponent> = {
    title: 'Base/Panel Stack',
    component: LibPanelStackComponent,
    tags: ['autodocs'],
    decorators: [
        moduleMetadata({
            imports: [LibPanelStackComponent, LibPanelStepDirective, LibBtnDirective],
        }),
    ],
    render: () => ({
        template: `
            <div style="width: 320px; border: 1px solid var(--ui-outline-variant); border-radius: 12px; background: var(--ui-surface-container); padding: 1rem;">
                <lib-panel-stack #stack>
                    <ng-template libPanelStep="root">
                        <h3 style="margin-top: 0;">Choose a payee</h3>
                        <ul style="list-style: none; padding: 0;">
                            <li>Grocery Store</li>
                            <li>Coffee Shop</li>
                        </ul>
                        <button libBtn appearance="outlined" type="button" (click)="stack.push('create')">
                            Create new payee
                        </button>
                    </ng-template>
                    <ng-template libPanelStep="create">
                        <h3 style="margin-top: 0;">Create payee</h3>
                        <label>
                            Name
                            <input type="text" style="display: block; width: 100%;" />
                        </label>
                        <div style="display: flex; gap: 0.5rem; margin-top: 1rem;">
                            <button libBtn="neutral" appearance="text" type="button" (click)="stack.pop()">Cancel</button>
                            <button libBtn appearance="filled" type="button" (click)="stack.pop()">Create</button>
                        </div>
                    </ng-template>
                </lib-panel-stack>
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibPanelStackComponent>;

export const TwoSteps: Story = {};

/**
 * Keyboard contract: push focuses the new step's first tabbable; Escape pops
 * one step (consumed — it must not bubble to a hosting overlay) and restores
 * focus to the element that triggered the push.
 */
export const PushPopFocus: Story = {
    play: async ({ canvasElement }) => {
        const { expect, userEvent, waitFor } = await import('storybook/test');

        const pushBtn = [...canvasElement.querySelectorAll('button')].find(b =>
            b.textContent.includes('Create new payee'),
        )!;
        await userEvent.click(pushBtn);

        // Focus lands on the create step's first tabbable (the name input).
        await waitFor(
            async () => {
                const input = canvasElement.querySelector<HTMLInputElement>('input[type="text"]');
                await expect(input).toBeTruthy();
                await expect(document.activeElement).toBe(input);
            },
            { timeout: 3000 },
        );

        // Escape pops back and restores focus to the push origin; the event
        // must be consumed by the stack (bubbles: false at the canvas root).
        let escaped = false;
        const spy = () => (escaped = true);
        document.body.addEventListener('keydown', spy);
        await userEvent.keyboard('{Escape}');
        document.body.removeEventListener('keydown', spy);

        await waitFor(
            async () => {
                await expect(
                    [...canvasElement.querySelectorAll('button')].some(b =>
                        b.textContent.includes('Create new payee'),
                    ),
                ).toBe(true);
                await expect(document.activeElement?.textContent).toContain('Create new payee');
            },
            { timeout: 3000 },
        );
        await expect(escaped).toBe(false);
    },
};
