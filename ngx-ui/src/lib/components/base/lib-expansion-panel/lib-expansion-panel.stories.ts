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
    // The header's hover state is a `::before` state-layer overlay (see
    // lib-expansion-panel.component.scss), not a background-color swap — the
    // swap it replaced could silently equal whatever surface the panel sat on
    // (a CDK dialog's background is `--ui-surface-container-high`, the same
    // token the old hover rule used) and disappear instead of standing out.
    // `requireChange` fails the build if a real hover ever again produces no
    // visible change, which plain contrast-holds would not catch.
    parameters: { hoverContrast: { requireChange: true } },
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

/**
 * Regression story for the "raw data" panel inside a transaction detail
 * dialog: `.cdk-dialog-container`'s background IS `--ui-surface-container-high`
 * (`styles/_components.scss`), the exact token the header's hover used to
 * swap its background to — the header visually dissolved into the dialog
 * chrome around the panel on hover instead of standing out as a control.
 * `requireDistinctFromAncestor` fails the build if that ever recurs.
 */
export const OnElevatedSurface: Story = {
    parameters: { hoverContrast: { requireChange: true, requireDistinctFromAncestor: true } },
    render: (args) => ({
        props: args,
        template: `
            <div style="background: var(--ui-surface-container-high); padding: 1.5rem;">
                <lib-expansion-panel [expanded]="expandedInput" style="max-width: 480px; display: block;">
                    <lib-expansion-panel-header>
                        <lib-panel-title>Raw data</lib-panel-title>
                    </lib-expansion-panel-header>
                    <pre style="padding: 0 1rem 1rem;">{{ '{ "id": "txn_123" }' }}</pre>
                </lib-expansion-panel>
            </div>
        `,
    }),
};
