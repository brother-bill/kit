import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibCommandBarComponent } from './lib-command-bar.component';
import { LibIconComponent } from '../lib-icon/lib-icon.component';
import { LibBtnDirective } from '../lib-button/lib-btn.directive';

/**
 * `lib-command-bar` is a bottom-edge disclosure: a single input whose focus
 * expands a projected panel that grows upward (search ⇄ AI command bar in
 * tt-budget). Escape collapses and is consumed; outside pointerdown or focus
 * leaving the bar collapses it.
 */
const meta: Meta<LibCommandBarComponent> = {
    title: 'Base/Command Bar',
    component: LibCommandBarComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [LibIconComponent, LibBtnDirective] })],
    render: () => ({
        template: `
            <div style="display: flex; flex-direction: column; justify-content: flex-end; min-height: 420px; max-width: 720px;">
                <lib-command-bar
                    placeholder="Search transactions… or ask AI"
                    inputLabel="Search transactions or ask AI"
                    panelLabel="Assistant">
                    <lib-icon libCommandBarPrefix name="search" style="color: var(--ui-on-surface-variant);" />
                    <button libCommandBarActions libBtn appearance="icon" type="button" aria-label="Ask AI">
                        <lib-icon name="auto_awesome" />
                    </button>
                    <div libCommandBarPanel style="padding: 1rem; display: flex; flex-direction: column; gap: 0.5rem;">
                        <span style="font-size: 0.75rem; font-weight: 600; color: var(--ui-on-surface-variant); text-transform: uppercase; letter-spacing: 0.06em;">Suggestions</span>
                        <button type="button" libBtn appearance="text">Top spending categories this month</button>
                        <button type="button" libBtn appearance="text">Any unusual transactions?</button>
                        <button type="button" libBtn appearance="text">How much on food &amp; dining?</button>
                    </div>
                </lib-command-bar>
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibCommandBarComponent>;

export const Default: Story = {};

/**
 * Focus expands the panel; Escape collapses it (and must be consumed — the
 * command bar owns its own back-out, like every other panel in the library).
 */
export const ExpandAndEscape: Story = {
    play: async ({ canvasElement }) => {
        const { expect, waitFor } = await import('storybook/test');
        const input = canvasElement.querySelector<HTMLInputElement>('.lib-command-bar__input')!;
        const panel = canvasElement.querySelector<HTMLElement>('.lib-command-bar__panel')!;

        input.focus();
        await waitFor(() => expect(panel.hidden).toBe(false));
        expect(input.getAttribute('aria-expanded')).toBe('true');

        input.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
        );
        await waitFor(() => expect(panel.hidden).toBe(true));
        expect(document.activeElement).toBe(input); // focus never moved
    },
};
