import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibDatepickerComponent } from './lib-datepicker.component';
import { LibDatepickerInputDirective } from './lib-datepicker-input.directive';
import { LibDatepickerToggleComponent } from './lib-datepicker-toggle.component';

/**
 * The datepicker trio working together: an `input[libDatepicker]` value accessor,
 * a `lib-datepicker-toggle` icon button, and the `lib-datepicker` popup that hosts
 * a calendar in a CDK overlay. Uses native `Date` — no `DateAdapter`.
 *
 * The input is labelled by a native `<label>` and the icon-only toggle carries an
 * `aria-label`, so the trio passes the axe gate.
 */
const meta: Meta<LibDatepickerComponent> = {
    title: 'Base/Datepicker',
    component: LibDatepickerComponent,
    tags: ['autodocs'],
    decorators: [
        moduleMetadata({
            imports: [
                LibDatepickerComponent,
                LibDatepickerInputDirective,
                LibDatepickerToggleComponent,
            ],
        }),
    ],
    argTypes: {
        startView: {
            control: 'inline-radio',
            options: ['month', 'year', 'multi-year'],
            description: 'View the calendar opens at',
        },
        minDate: { control: 'date', description: 'Earliest selectable date' },
        maxDate: { control: 'date', description: 'Latest selectable date' },
    },
    args: {
        startView: 'month',
        minDate: null,
        maxDate: null,
    },
    render: (args) => ({
        props: args,
        template: `
            <label for="dp-input" style="display: block; margin-bottom: 0.25rem;">
                Pick a date
            </label>
            <span style="display: inline-flex; align-items: center; gap: 0.25rem;">
                <input
                    id="dp-input"
                    [libDatepicker]="picker"
                    placeholder="MM/DD/YYYY"
                    style="height: 40px; padding: 0 0.5rem;" />
                <lib-datepicker-toggle [for]="picker" ariaLabel="Open calendar" />
            </span>
            <lib-datepicker
                #picker
                [startView]="startView"
                [minDate]="minDate"
                [maxDate]="maxDate" />
        `,
    }),
};

export default meta;
type Story = StoryObj<LibDatepickerComponent>;

export const Default: Story = {};

export const StartsInYearView: Story = { args: { startView: 'year' } };

export const Bounded: Story = {
    args: {
        minDate: new Date(2026, 0, 1),
        maxDate: new Date(2026, 11, 31),
    },
};
