import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import {
    LibExpansionPanelComponent,
    LibExpansionPanelHeaderComponent,
    LibPanelTitleComponent,
} from './lib-expansion-panel.component';

/**
 * `lib-expansion-panel` is an independent collapsible panel (no accordion
 * single-open coordination). The header is a `<button>` wired with
 * `aria-expanded`/`aria-controls`; the body (`role="region"`) is only in the DOM
 * while expanded. Two-way `[(expanded)]`.
 */
const meta: Meta<LibExpansionPanelComponent> = {
    title: 'Base/Expansion Panel',
    component: LibExpansionPanelComponent,
    tags: ['autodocs'],
    decorators: [
        moduleMetadata({
            imports: [
                LibExpansionPanelComponent,
                LibExpansionPanelHeaderComponent,
                LibPanelTitleComponent,
            ],
        }),
    ],
    argTypes: {
        // Public input alias is `expanded`; the class property is `expandedInput`
        // (`expanded` itself is an internal state signal).
        expandedInput: { control: 'boolean', description: 'Whether the panel is open' },
    },
    args: { expandedInput: false },
    render: (args) => ({
        props: args,
        template: `
            <lib-expansion-panel [expanded]="expandedInput" style="max-width: 480px; display: block;">
                <lib-expansion-panel-header>
                    <lib-panel-title>Advanced options</lib-panel-title>
                </lib-expansion-panel-header>
                <p style="padding: 0 1rem 1rem;">
                    Panel body content is only rendered while the panel is expanded.
                </p>
            </lib-expansion-panel>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibExpansionPanelComponent>;

export const Collapsed: Story = {};

export const Expanded: Story = { args: { expandedInput: true } };
