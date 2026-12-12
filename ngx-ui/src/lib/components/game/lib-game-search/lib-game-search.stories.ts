import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibGameSearchComponent } from './lib-game-search.component';

const PANEL =
    'background: var(--lib-game-menu-bg, #1a1a2e); color: var(--lib-game-menu-color, #ffffff);' +
    ' padding: 1.5rem; display: inline-grid; gap: 0.75rem; min-width: 20rem;';

/**
 * `lib-game-search` is a labelled native `<input type="search">` with a
 * clear button (`libGameBtn`) after it, drawn while there is something to
 * clear. Typing writes `[(value)]`; Escape clears what is typed (and is
 * consumed), and on an empty field bubbles so a dialog still closes.
 *
 * Best viewed with the **retro** look from the toolbar.
 */
const meta: Meta<LibGameSearchComponent> = {
    title: 'Game/Game Search',
    decorators: [moduleMetadata({ imports: [LibGameSearchComponent] })],
    tags: ['autodocs'],
    // No committed VRT baselines yet: they are captured in the canonical
    // container (scripts/vrt-in-container.sh update, or vrt.yml with
    // update_baselines=true), and this opt-out comes off with them.
    parameters: { vrt: { disable: true } },
};

export default meta;
type Story = StoryObj<LibGameSearchComponent>;

/** Empty: the label and the field, no clear button. */
export const Empty: Story = {
    render: () => ({
        props: { query: '' },
        template: `
            <div style="${PANEL}">
                <lib-game-search [(value)]="query" label="Search" placeholder="Item name" />
            </div>
        `,
    }),
};

/** Something typed: the clear button is there. */
export const WithText: Story = {
    render: () => ({
        props: { query: 'berry' },
        template: `
            <div style="${PANEL}">
                <lib-game-search [(value)]="query" label="Search" placeholder="Item name" />
            </div>
        `,
    }),
};

/** The label kept for a screen reader only, in a row that already says what it is. */
export const HiddenLabel: Story = {
    render: () => ({
        props: { query: '' },
        template: `
            <div style="${PANEL}">
                <lib-game-search [(value)]="query" label="Search the bag" labelHidden placeholder="Search" />
            </div>
        `,
    }),
};
