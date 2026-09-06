import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibDateRangeSelectPanelComponent } from './lib-date-range-select-panel.component';
import { LibDateRangeSelectTriggerDirective } from './lib-date-range-select-trigger.directive';
import type { DateRangeValue } from './lib-date-range-select-panel.component';

/**
 * Headless date-range select: a `libDateRangeSelectTrigger` button toggles a
 * `lib-date-range-select-panel` containing preset options (Angular Aria listbox)
 * plus an inline calendar for custom ranges. The trigger gets `aria-haspopup` /
 * `aria-expanded` from the directive and a visible text name from `displayValue()`.
 */
const meta: Meta<LibDateRangeSelectPanelComponent> = {
    title: 'Base/Date Range Select',
    component: LibDateRangeSelectPanelComponent,
    tags: ['autodocs'],
    decorators: [
        moduleMetadata({
            imports: [
                LibDateRangeSelectPanelComponent,
                LibDateRangeSelectTriggerDirective,
            ],
        }),
    ],
    argTypes: {
        label: { control: 'text', description: 'Label shown when nothing is selected' },
        disabled: { control: 'boolean', description: 'Disable the trigger' },
        value: { control: 'object', description: 'Two-way DateRangeValue' },
    },
    args: {
        label: 'Date',
        disabled: false,
        value: null,
        // Pinned to match the June-2026 dates the stories use. Without it the
        // preset labels read the real clock ("This month (September)") and the
        // VRT baseline rots monthly.
        referenceDate: new Date(2026, 5, 15),
    },
    render: (args) => ({
        props: args,
        template: `
            <div style="position: relative; display: inline-block;">
                <button
                    #trigger
                    libDateRangeSelectTrigger
                    [panel]="panel"
                    [disabled]="disabled"
                    type="button"
                    style="height: 40px; padding: 0 0.75rem; cursor: pointer;">
                    {{ panel.displayValue() }}
                </button>
                <lib-date-range-select-panel
                    #panel
                    [label]="label"
                    [disabled]="disabled"
                    [value]="value"
                    [referenceDate]="referenceDate"
                    [triggerElement]="trigger" />
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibDateRangeSelectPanelComponent>;

export const Empty: Story = {};

export const WithPreset: Story = {
    args: {
        value: {
            preset: 'thisMonth',
            start: new Date(2026, 5, 1),
            end: new Date(2026, 5, 30),
        } satisfies DateRangeValue,
    },
};

export const CustomRange: Story = {
    args: {
        value: {
            preset: null,
            start: new Date(2026, 5, 4),
            end: new Date(2026, 5, 18),
        } satisfies DateRangeValue,
    },
};
