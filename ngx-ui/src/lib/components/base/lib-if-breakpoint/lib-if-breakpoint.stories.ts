import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibIfBreakpointDirective } from './lib-if-breakpoint.directive';

/**
 * `*libIfBreakpoint` is a structural directive that renders its template only
 * when the current viewport matches the given matcher (`'phone'`, `'tablet'`,
 * `'compact'`, `'desktop'`, `'wide'`, `'extraWide'`), with an optional `else`
 * branch. Resize the Storybook preview to watch the branches swap. Children are
 * fully removed from the DOM when their matcher is false.
 */
const meta: Meta<LibIfBreakpointDirective> = {
    title: 'Base/If Breakpoint',
    decorators: [moduleMetadata({ imports: [LibIfBreakpointDirective] })],
    tags: ['autodocs'],
    render: () => ({
        template: `
            <div style="display: grid; gap: 8px;">
                <div *libIfBreakpoint="'compact'; else desktopShell"
                     style="padding: 12px; border-radius: 6px; background: var(--ui-surface-variant, #eee);">
                    Compact layout (viewport &lt; 960px)
                </div>
                <ng-template #desktopShell>
                    <div style="padding: 12px; border-radius: 6px; background: var(--ui-surface-variant, #eee);">
                        Desktop layout (viewport &ge; 960px)
                    </div>
                </ng-template>

                <div *libIfBreakpoint="'phone'"
                     style="padding: 12px; border-radius: 6px; background: var(--ui-primary-container, #d7e3ff);">
                    Phone-only content (&lt; 600px)
                </div>
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibIfBreakpointDirective>;

export const Default: Story = {};
