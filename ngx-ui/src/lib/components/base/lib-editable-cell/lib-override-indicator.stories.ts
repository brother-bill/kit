import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibOverrideIndicatorComponent } from './lib-override-indicator.component';

/**
 * Small amber corner triangle (Excel-style annotation) that marks an overridden
 * cell value. It is `aria-hidden` and positions itself in the top-right corner
 * of its nearest positioned ancestor, so it is shown here inside a relative box
 * alongside some sample cell content.
 */
const meta: Meta<LibOverrideIndicatorComponent> = {
    title: 'Base/Editable Cell/Override Indicator',
    component: LibOverrideIndicatorComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [LibOverrideIndicatorComponent] })],
    argTypes: {
        show: { control: 'boolean' },
        tooltip: { control: 'text' },
    },
    args: {
        show: true,
        tooltip: 'Value has been modified',
    },
    render: (args) => ({
        props: args,
        template: `
            <div style="position: relative; width: 200px; height: 44px; display: flex; align-items: center; padding: 0 12px; border: 1px solid var(--ui-outline, #ccc); border-radius: 4px;">
                <lib-override-indicator [show]="show" [tooltip]="tooltip" />
                <span>Edited value</span>
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibOverrideIndicatorComponent>;

export const Shown: Story = {};
export const Hidden: Story = { args: { show: false } };
