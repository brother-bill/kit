import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibTabsComponent, LibTabComponent } from './lib-tabs.component';

/**
 * `lib-tabs` is an ARIA `tablist`/`tab`/`tabpanel` group with roving-tabindex
 * arrow-key navigation and a two-way `[(selectedIndex)]`. Each `lib-tab` projects
 * its body into a deferred template, so only the active panel is in the DOM.
 */
const meta: Meta<LibTabsComponent> = {
    title: 'Base/Tabs',
    component: LibTabsComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [LibTabsComponent, LibTabComponent] })],
    argTypes: {
        // The public input alias is `selectedIndex`; the class property is `selectedIndexInput`.
        selectedIndexInput: { control: 'number', description: 'Active tab index (two-way)' },
    },
    args: { selectedIndexInput: 0 },
    render: (args) => ({
        props: args,
        template: `
            <lib-tabs [selectedIndex]="selectedIndexInput" style="max-width: 480px;">
                <lib-tab label="Overview">
                    <p style="padding: 1rem;">Account overview and recent activity.</p>
                </lib-tab>
                <lib-tab label="Transactions">
                    <p style="padding: 1rem;">A table of transactions would render here.</p>
                </lib-tab>
                <lib-tab label="Settings">
                    <p style="padding: 1rem;">Per-account settings.</p>
                </lib-tab>
            </lib-tabs>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibTabsComponent>;

export const Default: Story = {};

export const SecondTabActive: Story = { args: { selectedIndexInput: 1 } };
