import type { Meta, StoryObj } from '@storybook/angular';
import { LibStatComponent } from './lib-stat.component';

/**
 * A single labelled figure: label, value, optional unit, optional delta.
 *
 * The value is machine output and renders in the display face with
 * `tabular-nums`, so a live figure does not reflow its row as it ticks; the
 * label is a person speaking and renders in the UI face. Both come from the
 * theme tokens, not from this component.
 *
 * The delta's direction is carried by a trend arrow plus a text sign — never
 * by colour alone (WCAG 1.4.1) — and stays in the neutral ink, because the
 * component cannot know whether up is good: spend up is bad, uptime up is
 * good. Consumers that do know may colour via `[data-direction]`.
 */
const meta: Meta<LibStatComponent> = {
    title: 'Instrument/Stat',
    component: LibStatComponent,
    tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<LibStatComponent>;

/** The fleet's most-watched number, formatted by the consumer. */
export const Default: Story = {
    args: { label: 'Spend today', value: '$21.73', delta: 8.28 },
};

/** A unit reads as part of the figure, one step quieter. */
export const WithUnit: Story = {
    args: { label: 'Disk', value: 412, unit: 'GB' },
};

/** All three directions. Flat is a statement, not an absence — it says "measured, unchanged". */
export const Deltas: Story = {
    render: () => ({
        template: `
            <div style="display: flex; gap: 2rem; flex-wrap: wrap;">
                <lib-stat label="Queue depth" [value]="7" [delta]="3" />
                <lib-stat label="Turns per job" [value]="88" [delta]="-25" />
                <lib-stat label="Machines" [value]="3" [delta]="0" />
            </div>
        `,
        moduleMetadata: { imports: [LibStatComponent] },
    }),
};

/**
 * The 390px phone column, which is the first place the console needs this.
 * Two figures share a row and the rest stack; nothing sets a width on the
 * component itself.
 */
export const PhoneColumn: Story = {
    render: () => ({
        template: `
            <div style="inline-size: 390px; display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; padding: 1rem; background: var(--ui-surface-container); border-radius: var(--radius-lg);">
                <lib-stat label="Spend today" value="$21.73" [delta]="8.28" />
                <lib-stat label="Jobs run" [value]="6" [delta]="2" />
                <lib-stat label="Turns per job" [value]="88" [delta]="-25" />
                <lib-stat label="Wall clock" value="41" unit="min" />
            </div>
        `,
        moduleMetadata: { imports: [LibStatComponent] },
    }),
};

/**
 * The ten-second check from responsive.md: root font size at 24px, phone
 * width. Everything is sized in rem or em, so the figures grow and the
 * reading wraps rather than clips. Excluded from the docs page because
 * `rootFontSize` acts on the document root, which docs-page stories share.
 */
export const EnlargedRootFont: Story = {
    parameters: { rootFontSize: '24px', docs: { disable: true } },
    render: () => ({
        template: `
            <div style="inline-size: 390px; display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; padding: 1rem; background: var(--ui-surface-container); border-radius: var(--radius-lg);">
                <lib-stat label="Spend today" value="$21.73" [delta]="8.28" />
                <lib-stat label="Turns per job" [value]="88" [delta]="-25" />
            </div>
        `,
        moduleMetadata: { imports: [LibStatComponent] },
    }),
};
