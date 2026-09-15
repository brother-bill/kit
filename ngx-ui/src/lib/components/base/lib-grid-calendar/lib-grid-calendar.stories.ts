import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibGridCalendarComponent } from './lib-grid-calendar.component';
import type { CalendarDayData } from './lib-grid-calendar.types';

/**
 * Infinitely scrollable accessible calendar grid. The story feeds a small map of
 * aggregated day data (inflow / outflow / count) keyed by `YYYY-MM-DD` and lets
 * the component virtual-scroll around the current month.
 */
function buildDayData(): Map<string, CalendarDayData> {
    const map = new Map<string, CalendarDayData>();
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const seed: [string, CalendarDayData][] = [
        [`${y}-${m}-03`, { inflow: -1200, outflow: 0, count: 1 }],
        [`${y}-${m}-08`, { inflow: 0, outflow: 84.5, count: 3 }],
        [`${y}-${m}-12`, { inflow: -250, outflow: 42, count: 2 }],
        [`${y}-${m}-19`, { inflow: 0, outflow: 320, count: 5 }],
        [`${y}-${m}-25`, { inflow: -3000, outflow: 0, count: 1 }],
    ];
    for (const [key, data] of seed) map.set(key, data);
    return map;
}

const meta: Meta<LibGridCalendarComponent> = {
    title: 'Base/Grid Calendar',
    component: LibGridCalendarComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [LibGridCalendarComponent] })],
    // The component derives "today" internally (highlight + scroll anchor), so
    // pixels change every day — no stable baseline is possible without faking
    // the clock. Axe, theme-matrix, and hover-contrast checks still run.
    parameters: { vrt: { disable: true } },
    argTypes: {
        selectionMode: {
            control: 'inline-radio',
            options: ['none', 'single', 'multi'],
        },
        currencyCode: { control: 'text' },
        ariaLabel: { control: 'text' },
        showInflow: { control: 'boolean' },
        showOutflow: { control: 'boolean' },
    },
    args: {
        dayData: buildDayData(),
        selectionMode: 'single',
        currencyCode: 'USD',
        ariaLabel: 'Transaction calendar',
        showInflow: true,
        showOutflow: true,
    },
    render: (args) => ({
        props: args,
        template: `
            <div style="width: 560px; height: 460px;">
                <lib-grid-calendar
                    [dayData]="dayData"
                    [selectionMode]="selectionMode"
                    [currencyCode]="currencyCode"
                    [ariaLabel]="ariaLabel"
                    [showInflow]="showInflow"
                    [showOutflow]="showOutflow" />
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibGridCalendarComponent>;

export const Default: Story = {};
export const MultiSelect: Story = { args: { selectionMode: 'multi' } };

/**
 * The transactions view's configuration: multi-select with checkboxes, one
 * buffer month, and the whole month fitted to a block the height of the
 * container — 420px here, which puts a six-week month on 62px rows and so
 * exercises the compact one-line amounts.
 */
export const FitMonth: Story = {
    args: { selectionMode: 'multi', bufferMonths: 1, fitMonth: true },
    render: (args) => ({
        props: args,
        template: `
            <div style="width: 560px; height: 420px;">
                <lib-grid-calendar
                    [dayData]="dayData"
                    [selectionMode]="selectionMode"
                    [bufferMonths]="bufferMonths"
                    [fitMonth]="fitMonth"
                    style="display: block; height: 100%;" />
            </div>
        `,
    }),
};
