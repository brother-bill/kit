import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibDatepickerComponent } from './lib-datepicker.component';
import { LibDatepickerInputDirective } from './lib-datepicker-input.directive';
import { LibDatepickerToggleComponent } from './lib-datepicker-toggle.component';
import { LibFormFieldComponent } from '../lib-form-field/lib-form-field.component';
import {
    LibLabelComponent,
    LibPrefixDirective,
    LibSuffixDirective,
} from '../lib-form-field/lib-form-field-parts';
import { LibInputDirective } from '../lib-form-field/lib-input.directive';
import { LibIconComponent } from '../lib-icon/lib-icon.component';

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

/**
 * Owner report: panels opened from a form field sat right of its outlined
 * border (box padding + prefix + gap) and ended short of it. With a prefix
 * icon in the field — the worst case — the open calendar's pane must share the
 * box's left edge and width (±1px) — the field here is wider than the
 * calendar, which then fills the pane. The pane is portaled outside
 * `#storybook-root`, so a VRT crop would not show it: the geometry is the
 * assertion, and `playGate` makes it a real gate.
 */
export const FlushWithPrefixedField: Story = {
    parameters: { playGate: true, vrt: { disable: true } },
    render: () => ({
        moduleMetadata: {
            imports: [
                LibFormFieldComponent,
                LibLabelComponent,
                LibPrefixDirective,
                LibSuffixDirective,
                LibInputDirective,
                LibIconComponent,
            ],
        },
        template: `
            <lib-form-field style="width: 360px;">
                <lib-icon libPrefix name="event" />
                <lib-label>Date</lib-label>
                <input libInput [libDatepicker]="picker" placeholder="MM/DD/YYYY" />
                <lib-datepicker-toggle libSuffix [for]="picker" ariaLabel="Open calendar" />
            </lib-form-field>
            <lib-datepicker #picker />
        `,
    }),
    play: async ({ canvasElement }) => {
        const { expect, userEvent, waitFor } = await import('storybook/test');
        await userEvent.click(
            canvasElement.querySelector<HTMLButtonElement>('.lib-datepicker-toggle__btn')!,
        );
        await waitFor(() => expect(document.querySelector('.lib-datepicker-panel')).toBeTruthy());
        // One settled frame: the overlay re-positions after first render.
        await new Promise(requestAnimationFrame);
        const box = canvasElement.querySelector('.lib-form-field__box')!.getBoundingClientRect();
        const pane = document
            .querySelector('.lib-datepicker-panel')!
            .closest('.cdk-overlay-pane')!
            .getBoundingClientRect();
        await expect(Math.abs(pane.left - box.left)).toBeLessThanOrEqual(1);
        await expect(Math.abs(pane.width - box.width)).toBeLessThanOrEqual(1);
    },
};
