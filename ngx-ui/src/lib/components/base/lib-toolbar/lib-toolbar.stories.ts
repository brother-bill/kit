import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibToolbarComponent } from './lib-toolbar.component';
import { LibBtnDirective } from '../lib-button/lib-btn.directive';
import { LibIconComponent } from '../lib-icon/lib-icon.component';

/**
 * `lib-toolbar` is the app-shell header bar — a `<header role="banner">` that lays
 * its projected content out in a flex row. Icon-only controls inside it still need
 * their own `aria-label`.
 */
const meta: Meta<LibToolbarComponent> = {
    title: 'Base/Toolbar',
    component: LibToolbarComponent,
    tags: ['autodocs'],
    decorators: [
        moduleMetadata({ imports: [LibToolbarComponent, LibBtnDirective, LibIconComponent] }),
    ],
    render: () => ({
        template: `
            <lib-toolbar style="border-bottom: 1px solid var(--ui-outline-variant, #ccc);">
                <button libBtn="neutral" appearance="text" aria-label="Open navigation menu">
                    <lib-icon name="menu" />
                </button>
                <span style="font-weight: 600;">tt-budget</span>
                <span style="flex: 1;"></span>
                <button libBtn="neutral" appearance="text" aria-label="Search">
                    <lib-icon name="search" />
                </button>
                <button libBtn="primary" appearance="filled">New</button>
            </lib-toolbar>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibToolbarComponent>;

export const Default: Story = {};
