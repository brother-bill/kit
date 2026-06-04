import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibExternalLinkDirective } from './lib-external-link.directive';

/**
 * `libExternalLink` has the bare `a` selector, so it augments every anchor it
 * sees. External hrefs get `target="_blank"` + `rel="noopener noreferrer"` and a
 * visually-hidden "opens in new tab" label for screen readers; internal links
 * and `mailto:` are left alone. The links below carry meaningful text so they
 * pass the axe gate.
 */
const meta: Meta<LibExternalLinkDirective> = {
    title: 'Base/External Link',
    decorators: [moduleMetadata({ imports: [LibExternalLinkDirective] })],
    tags: ['autodocs'],
    render: () => ({
        template: `
            <div style="display: grid; gap: 8px; font-size: 1rem;">
                <a href="https://angular.dev">Angular documentation (external)</a>
                <a href="/settings">Account settings (internal)</a>
                <a href="mailto:support@example.com">Email support (mailto)</a>
                <a href="/internal" [libExternalLink]="true">Forced external behavior</a>
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibExternalLinkDirective>;

export const Default: Story = {};
