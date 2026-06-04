import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibSkipLinkComponent } from './lib-skip-link.component';
import type { LibSkipLinkTarget } from './lib-skip-link.types';

/**
 * "Skip to content" navigation (WCAG 2.4.1 Bypass Blocks). The links are visually
 * hidden until focused, then appear at the top-left; activating one moves focus to
 * the target landmark. Place it as the first focusable element of the shell. Tab
 * into the preview to reveal the links. Targets must exist in the DOM, so a `<nav>`
 * and `<main>` are rendered alongside.
 */
const links: LibSkipLinkTarget[] = [
    { targetId: 'main-content', label: 'Skip to main content' },
    { targetId: 'main-navigation', label: 'Skip to navigation' },
];

const meta: Meta<LibSkipLinkComponent> = {
    title: 'Base/Skip Link',
    component: LibSkipLinkComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [LibSkipLinkComponent] })],
    argTypes: {
        links: { control: 'object', description: 'Skip-link targets' },
        navLabel: { control: 'text', description: 'aria-label for the skip-link region' },
    },
    args: { links, navLabel: 'Skip links' },
    render: (args) => ({
        props: args,
        template: `
            <div>
                <lib-skip-link [links]="links" [navLabel]="navLabel" />
                <nav id="main-navigation" aria-label="Primary" style="padding: 1rem;">
                    <a href="#">Dashboard</a> · <a href="#">Transactions</a>
                </nav>
                <main id="main-content" style="padding: 1rem;">
                    <h1>Main content</h1>
                    <p>Press Tab to reveal the skip links above.</p>
                </main>
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibSkipLinkComponent>;

export const Default: Story = {};
