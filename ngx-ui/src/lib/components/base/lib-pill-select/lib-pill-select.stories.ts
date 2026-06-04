import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibPillSelectPanelComponent } from './lib-pill-select-panel.component';
import { LibPillSelectTriggerDirective } from './lib-pill-select-trigger.directive';
import { LibBtnDirective } from '../lib-button/lib-btn.directive';
import type { PillSelectOption } from './lib-pill-select.types';

/**
 * Single-select pill dropdown. The headless `lib-pill-select-panel` renders only
 * the popup; a `button[libPillSelectTrigger]` opens it and the panel is anchored
 * to that button via `[triggerElement]`. The panel is absolutely positioned, so
 * the trigger lives inside a `position: relative` wrapper. Options render lazily
 * on open, so axe sees the labelled trigger button at load.
 */
const options: PillSelectOption[] = [
    { value: 'income', label: 'Income', icon: 'trending_up' },
    { value: 'expense', label: 'Expense', icon: 'trending_down' },
    { value: 'transfer', label: 'Transfer', icon: 'swap_horiz' },
    { value: 'archived', label: 'Archived', icon: 'archive', disabled: true },
];

const meta: Meta<LibPillSelectPanelComponent> = {
    title: 'Base/Pill Select',
    component: LibPillSelectPanelComponent,
    tags: ['autodocs'],
    decorators: [
        moduleMetadata({
            imports: [
                LibPillSelectPanelComponent,
                LibPillSelectTriggerDirective,
                LibBtnDirective,
            ],
        }),
    ],
    argTypes: {
        options: { control: 'object', description: 'Selectable options' },
        label: { control: 'text', description: 'Label shown when nothing is selected' },
        value: { control: 'text', description: 'Selected option value' },
        disabled: { control: 'boolean' },
    },
    args: { options, label: 'Type', value: null, disabled: false },
    render: (args) => ({
        props: args,
        template: `
            <div style="position: relative; display: inline-block;">
                <button
                    #trigger
                    libBtn="neutral"
                    appearance="outlined"
                    libPillSelectTrigger
                    [panel]="panel">
                    {{ panel.displayValue() }}
                </button>
                <lib-pill-select-panel
                    #panel
                    [triggerElement]="trigger"
                    [options]="options"
                    [label]="label"
                    [value]="value"
                    [disabled]="disabled" />
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibPillSelectPanelComponent>;

export const Default: Story = {};

export const Preselected: Story = { args: { value: 'expense' } };

export const Disabled: Story = { args: { disabled: true } };
