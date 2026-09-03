import type { Meta, StoryObj } from '@storybook/angular';
import { LibCapacityMeterComponent } from './lib-capacity-meter.component';

/**
 * How full something is, when the units are countable.
 *
 * Segmented rather than smooth, because the things this measures come in whole
 * units. A bar at 75% invites "three of four, or six of eight?"; eight cells
 * answer it without a tooltip. Past `maxSegments` it becomes a continuous bar,
 * since nobody counts thirty cells.
 *
 * Tone is derived from fullness rather than passed in — "nearly full" is a
 * property of the number, and leaving it to the caller is how two meters on one
 * page end up disagreeing about what 90% means.
 *
 * Renders as `role="meter"` with an `aria-valuetext` that says the fraction in
 * words, because "6" alone tells a screen-reader user nothing.
 */
const meta: Meta<LibCapacityMeterComponent> = {
    title: 'Instrument/Capacity meter',
    component: LibCapacityMeterComponent,
    tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<LibCapacityMeterComponent>;

/** The fleet's real case: cpuBudget 8, an agent job costs 4, so two fit. */
export const CpuBudget: Story = {
    args: { label: 'CPU budget', value: 6, max: 8 },
};

/** Every tone, which the component picks from fullness alone. */
export const Tones: Story = {
    render: () => ({
        template: `
            <div style="display: grid; gap: 0.75rem; max-width: 22rem; font: var(--ui-body-small);">
                <div>2 of 8 &mdash; nominal<br /><lib-capacity-meter label="Nominal" [value]="2" [max]="8" /></div>
                <div>7 of 8 &mdash; high<br /><lib-capacity-meter label="High" [value]="7" [max]="8" /></div>
                <div>8 of 8 &mdash; full<br /><lib-capacity-meter label="Full" [value]="8" [max]="8" /></div>
            </div>
        `,
        moduleMetadata: { imports: [LibCapacityMeterComponent] },
    }),
};

/** Past twelve units the cells stop earning their keep. */
export const ContinuousAboveMaxSegments: Story = {
    args: { label: 'Disk', value: 412, max: 1000, unit: 'GB' },
};

/**
 * Over-budget clamps rather than overflowing. A runner can genuinely report
 * capacity above its budget, and a meter drawing nine cells in an eight-cell
 * track is a layout bug on top of a data problem.
 */
export const OverBudgetClamps: Story = {
    args: { label: 'CPU budget', value: 99, max: 8 },
};
