import type { Meta, StoryObj } from '@storybook/angular';

const SCALES = [
    'display-large',
    'display-medium',
    'display-small',
    'headline-large',
    'headline-medium',
    'headline-small',
    'title-large',
    'title-medium',
    'title-small',
    'body-large',
    'body-medium',
    'body-small',
    'label-large',
    'label-medium',
    'label-small',
] as const;

const specimenRows = SCALES.map(
    scale => `
        <div style="display: grid; grid-template-columns: 9.5rem 1fr; gap: 1rem; align-items: baseline; padding: 0.5rem 0; border-bottom: 1px solid var(--ui-outline-variant);">
            <code style="font: var(--ui-label-medium); letter-spacing: var(--ui-label-medium-tracking); color: var(--ui-on-surface-variant);">${scale}</code>
            <div style="font: var(--ui-${scale}); letter-spacing: var(--ui-${scale}-tracking); overflow-wrap: anywhere;">Budget every dollar, kindly.</div>
        </div>`,
).join('');

/**
 * The ngx-ui type system. Two families, one token layer:
 *
 * - `--ui-font-family-display` — **Fraunces Variable** (warm serif): display,
 *   headline and title-large scales.
 * - `--ui-font-family` — **Public Sans Variable** (UI sans, tabular figures):
 *   title-medium and below, body, label.
 *
 * Every scale ships part tokens (`--ui-<scale>-{font,size,line-height,weight,tracking}`)
 * plus a `font` shorthand (`--ui-<scale>`). Tracking values are aesthetic
 * defaults only — WCAG 1.4.12 lets users force their own text spacing, and the
 * test-runner's text-spacing probe verifies nothing clips when they do.
 * Money columns pair any scale with `.ui-tabular-nums`.
 */
const meta: Meta = {
    title: 'Foundations/Typography',
    tags: ['autodocs'],
};

export default meta;
type Story = StoryObj;

export const TypeScale: Story = {
    render: () => ({
        template: `
            <section aria-label="Type scale specimens" style="max-width: 56rem;">
                ${specimenRows}
            </section>
        `,
    }),
};

export const MoneyAndNumerals: Story = {
    render: () => ({
        template: `
            <section aria-label="Numeral alignment specimens" style="max-width: 24rem;">
                <p style="font: var(--ui-body-medium); letter-spacing: var(--ui-body-medium-tracking); color: var(--ui-on-surface-variant);">
                    Amount columns use <code>.ui-tabular-nums</code> so digits share one
                    width and decimals align down the column.
                </p>
                <div role="table" aria-label="Sample transactions" style="border: 1px solid var(--ui-outline-variant); border-radius: var(--radius-lg); overflow: hidden;">
                    <div role="row" style="display: flex; justify-content: space-between; gap: 1rem; padding: 0.5rem 0.75rem; background: var(--ui-surface-container);">
                        <span role="columnheader" style="font: var(--ui-label-medium); letter-spacing: var(--ui-label-medium-tracking);">Payee</span>
                        <span role="columnheader" style="font: var(--ui-label-medium); letter-spacing: var(--ui-label-medium-tracking);">Amount</span>
                    </div>
                    <div role="row" style="display: flex; justify-content: space-between; gap: 1rem; padding: 0.5rem 0.75rem;">
                        <span role="cell" style="font: var(--ui-body-medium);">Grocery Basket</span>
                        <span role="cell" class="ui-tabular-nums" style="font: var(--ui-body-medium);">&minus;$118.20</span>
                    </div>
                    <div role="row" style="display: flex; justify-content: space-between; gap: 1rem; padding: 0.5rem 0.75rem;">
                        <span role="cell" style="font: var(--ui-body-medium);">Paycheck</span>
                        <span role="cell" class="ui-tabular-nums" style="font: var(--ui-body-medium); color: var(--ui-success);">+$1,890.55</span>
                    </div>
                    <div role="row" style="display: flex; justify-content: space-between; gap: 1rem; padding: 0.5rem 0.75rem;">
                        <span role="cell" style="font: var(--ui-body-medium);">Utilities</span>
                        <span role="cell" class="ui-tabular-nums" style="font: var(--ui-body-medium);">&minus;$74.01</span>
                    </div>
                </div>
            </section>
        `,
    }),
};
