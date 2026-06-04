import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibDateCellComponent } from './lib-date-cell.component';

/**
 * Inline-editable date cell. Renders a formatted date and opens `lib-datepicker`
 * (actions mode) on activation. `value` is a `YYYY-MM-DD` string.
 */
const meta: Meta<LibDateCellComponent> = {
    title: 'Base/Editable Cell/Date Cell',
    component: LibDateCellComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [LibDateCellComponent] })],
    argTypes: {
        value: { control: 'text' },
        dateFormat: { control: 'text' },
        disabled: { control: 'boolean' },
    },
    args: {
        value: '2026-01-15',
        dateFormat: 'MMM d, y',
        disabled: false,
    },
    render: (args) => ({
        props: args,
        template: `
            <div style="position: relative; width: 200px; height: 44px; border: 1px solid var(--ui-outline, #ccc); border-radius: 4px;">
                <lib-date-cell
                    [value]="value"
                    [dateFormat]="dateFormat"
                    [disabled]="disabled" />
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibDateCellComponent>;

export const Default: Story = {};
export const Disabled: Story = { args: { disabled: true } };
