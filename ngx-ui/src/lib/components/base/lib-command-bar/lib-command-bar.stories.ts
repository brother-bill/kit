import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibCommandBarComponent } from './lib-command-bar.component';
import { LibIconComponent } from '../lib-icon/lib-icon.component';
import { LibBtnDirective } from '../lib-button/lib-btn.directive';

/**
 * `lib-command-bar` composes a textbox and labeled region: input focus
 * expands a projected panel that grows upward (search ⇄ AI command bar in
 * tt-budget). Escape collapses and is consumed; outside pointerdown or focus
 * leaving the bar collapses it.
 */
const meta: Meta<LibCommandBarComponent> = {
    title: 'Base/Command Bar',
    component: LibCommandBarComponent,
    tags: ['autodocs'],
    parameters: { playGate: true },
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
 * Bar-above-content variant: `panelPosition="below"` drops the panel down and
 * `[autoExpand]="false"` keeps it closed on focus (typing must not cover the
 * content being filtered) — only an explicit `open()` expands it.
 *
 * `(inputFocus)` still fires in this mode. That is the hook for a host that
 * owns a SECOND surface under the bar — tt-budget's transactions search opens
 * its filter panel on focus while the bar's own panel keeps the AI chat, which
 * must not appear until asked.
 */
export const PanelBelowExplicitOpen: Story = {
    // Interaction story: it ends with the panel open, and that end state races
    // the per-combo re-render — no deterministic frame to baseline.
    parameters: { vrt: { disable: true } },
    render: () => ({
        template: `
            <div style="max-width: 720px;">
                <lib-command-bar
                    #bar
                    panelPosition="below"
                    [autoExpand]="false"
                    placeholder="Search transactions… or ask AI"
                    inputLabel="Search transactions or ask AI"
                    panelLabel="Assistant">
                    <lib-icon libCommandBarPrefix name="search" style="color: var(--ui-on-surface-variant);" />
                    <button libCommandBarActions libBtn appearance="icon" type="button" aria-label="Ask AI" (click)="bar.open()">
                        <lib-icon name="auto_awesome" />
                    </button>
                    <div libCommandBarPanel style="padding: 1rem;">
                        <button type="button" libBtn appearance="text">Top spending categories</button>
                    </div>
                </lib-command-bar>
                <p style="margin-top: 1rem; color: var(--ui-on-surface-variant);">Content the search filters lives here.</p>
            </div>
        `,
    }),
    play: async ({ canvasElement }) => {
        const { expect, waitFor, userEvent } = await import('storybook/test');
        const input = canvasElement.querySelector<HTMLInputElement>('.lib-command-bar__input')!;
        const panel = canvasElement.querySelector<HTMLElement>('.lib-command-bar__panel')!;

        // Focus alone must NOT expand.
        await userEvent.click(input);
        await expect(panel.hidden).toBe(true);
        await expect(input).not.toHaveAttribute('aria-expanded');
        await expect(input).toHaveAttribute('aria-controls', panel.id);

        // The explicit action opens it, dropping downward below the bar.
        const ask = canvasElement.querySelector<HTMLButtonElement>('[aria-label="Ask AI"]')!;
        await userEvent.click(ask);
        await waitFor(() => expect(panel.hidden).toBe(false));
        // Visibility changes before the entrance transform has settled. Wait
        // for the actual animation state before measuring the final placement.
        await waitFor(async () => {
            await expect(panel.getAnimations().some(animation =>
                animation.pending || animation.playState === 'running',
            )).toBe(false);
            const barRect = canvasElement
                .querySelector<HTMLElement>('.lib-command-bar__bar')!
                .getBoundingClientRect();
            await expect(panel.getBoundingClientRect().top).toBeGreaterThanOrEqual(barRect.bottom - 1);
        });
    },
};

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
        await expect(input).not.toHaveAttribute('aria-expanded');
        await expect(input).toHaveAttribute('aria-controls', panel.id);
        await expect(document.activeElement).toBe(input);

        const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
        input.dispatchEvent(escape);
        await expect(escape.defaultPrevented).toBe(true);
        await waitFor(() => expect(panel.hidden).toBe(true));
        await expect(document.activeElement).toBe(input); // focus never moved
    },
};

/**
 * A bar that never expands (`[withPanel]="false"`, a plain search field): the
 * input drops its own outline, so the bar must still draw a focus ring while
 * the input has focus. Before LIB-26 the ring existed only under
 * `.lib-command-bar--expanded`, and this bar showed no focus at all (2.4.7).
 *
 * Out of VRT: the play function is the assertion, and the focused end state
 * has no committed baseline.
 */
export const PlainFieldFocusRing: Story = {
    parameters: { vrt: { disable: true } },
    render: () => ({
        template: `
            <div style="max-width: 720px;">
                <lib-command-bar
                    [withPanel]="false"
                    placeholder="Search transactions"
                    inputLabel="Search transactions">
                    <lib-icon libCommandBarPrefix name="search" style="color: var(--ui-on-surface-variant);" />
                    <button libCommandBarActions libBtn appearance="icon" type="button" aria-label="Filters">
                        <lib-icon name="filter_list" />
                    </button>
                </lib-command-bar>
            </div>
        `,
    }),
    play: async ({ canvasElement }) => {
        const { expect, waitFor } = await import('storybook/test');
        const host = canvasElement.querySelector<HTMLElement>('lib-command-bar')!;
        const bar = canvasElement.querySelector<HTMLElement>('.lib-command-bar__bar')!;
        const input = canvasElement.querySelector<HTMLInputElement>('.lib-command-bar__input')!;

        const resting = getComputedStyle(bar).boxShadow;
        input.focus();
        await expect(document.activeElement).toBe(input);
        await expect(host).not.toHaveClass('lib-command-bar--expanded');
        // The ring is on (wait out the box-shadow transition).
        await waitFor(() => {
            const shadow = getComputedStyle(bar).boxShadow;
            return expect(shadow !== 'none' && shadow !== resting).toBe(true);
        });

        // An action button keeps its own ring; the field does not light up.
        canvasElement.querySelector<HTMLButtonElement>('[aria-label="Filters"]')!.focus();
        await waitFor(() => expect(getComputedStyle(bar).boxShadow).toBe(resting));

        // Leave the story at rest.
        (document.activeElement as HTMLElement | null)?.blur();
    },
};
