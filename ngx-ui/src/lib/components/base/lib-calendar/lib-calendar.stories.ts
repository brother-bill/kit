import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibCalendarComponent } from './lib-calendar.component';

/**
 * `lib-calendar` is a framework-neutral calendar (day / month / year views) with
 * full keyboard support and an ARIA `grid`. It uses native `Date` — no
 * `DateAdapter` required — so it renders under the catalog's default DI.
 */
const meta: Meta<LibCalendarComponent> = {
    title: 'Base/Calendar',
    component: LibCalendarComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [LibCalendarComponent] })],
    argTypes: {
        startView: {
            control: 'inline-radio',
            options: ['month', 'year', 'multi-year'],
            description: 'View the calendar opens at',
        },
        selected: { control: 'date', description: 'Currently selected date' },
        startAt: { control: 'date', description: 'Date the calendar opens at' },
        minDate: { control: 'date', description: 'Earliest selectable date' },
        maxDate: { control: 'date', description: 'Latest selectable date' },
    },
    args: {
        startView: 'month',
        selected: new Date(2026, 5, 12),
        startAt: new Date(2026, 5, 12),
        minDate: null,
        maxDate: null,
    },
    render: (args) => ({
        props: args,
        template: `
            <lib-calendar
                [startView]="startView"
                [selected]="selected"
                [startAt]="startAt"
                [minDate]="minDate"
                [maxDate]="maxDate"
                style="display: inline-block; width: 296px;" />
        `,
    }),
};

export default meta;
type Story = StoryObj<LibCalendarComponent>;

export const Month: Story = {};

export const YearView: Story = { args: { startView: 'year' } };

export const WithMinMax: Story = {
    args: {
        minDate: new Date(2026, 5, 5),
        maxDate: new Date(2026, 5, 20),
    },
};
