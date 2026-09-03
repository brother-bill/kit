import type { Meta, StoryObj } from '@storybook/angular';
import { LibSparklineComponent } from './lib-sparkline.component';

/**
 * A shape, not a chart: where a number has been, in the space a number occupies.
 *
 * No axes, no grid, no legend. A sparkline earns its place by sitting inline
 * next to the current value, so the reader gets the trend without leaving the
 * row. The moment it needs a scale it wants to be a real chart, and this is the
 * wrong component.
 *
 * It renders as `role="img"` with a label stating the range, the latest value
 * and the direction — "a line that goes up" describes nothing to someone who
 * cannot see it.
 */
const meta: Meta<LibSparklineComponent> = {
    title: 'Instrument/Sparkline',
    component: LibSparklineComponent,
    tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<LibSparklineComponent>;

/** The four measured fleet jobs, in the order they ran. */
export const DailySpend: Story = {
    args: { label: 'Daily spend', values: [7.96, 10.79, 15.37, 13.45], unit: '$' },
};

/** Inline beside its value, which is the only place a sparkline belongs. */
export const InARow: Story = {
    render: () => ({
        template: `
            <table style="border-collapse: collapse; font: var(--ui-body-small); min-width: 24rem;">
                <tbody>
                    <tr>
                        <td style="padding: 0.5rem 1rem 0.5rem 0;">temple-of-taha-wsl</td>
                        <td style="padding: 0.5rem 1rem 0.5rem 0;">
                            <lib-sparkline label="wsl turns" [values]="[40, 55, 51, 78, 96, 88, 113]" />
                        </td>
                        <td style="font-variant-numeric: tabular-nums;">113</td>
                    </tr>
                    <tr>
                        <td style="padding: 0.5rem 1rem 0.5rem 0;">temple-of-taha-win</td>
                        <td style="padding: 0.5rem 1rem 0.5rem 0;">
                            <lib-sparkline label="win turns" [values]="[90, 84, 70, 66, 51, 44, 30]" />
                        </td>
                        <td style="font-variant-numeric: tabular-nums;">30</td>
                    </tr>
                </tbody>
            </table>
        `,
        moduleMetadata: { imports: [LibSparklineComponent] },
    }),
};

/** With the area fill, for a single hero figure rather than a column of rows. */
export const WithArea: Story = {
    args: { label: 'Cache reads', values: [8.7, 12.9, 17.6, 17.4], unit: 'M', area: true },
};

/**
 * A flat series sits down the middle rather than clinging to an edge, and
 * emits no NaN — the range it would otherwise divide by is zero.
 */
export const FlatSeries: Story = {
    args: { label: 'Idle machines', values: [3, 3, 3, 3, 3] },
};

/** One point is not a trend, so nothing is drawn. */
export const NotEnoughData: Story = {
    args: { label: 'Spend', values: [12], unit: '$' },
};
