import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibGameButtonDirective } from './lib-game-button.directive';

/**
 * `libGameBtn` is an attribute directive applied to a native `<button>` or `<a>`,
 * so it stays keyboard- and screen-reader-accessible by default. It adds the
 * `lib-game-btn` host class plus a `data-variant` attribute that the library SCSS
 * keys off; all visuals are driven by `--lib-game-btn-*` custom properties.
 *
 * Best viewed with the **retro** look from the toolbar.
 */
const meta: Meta<LibGameButtonDirective> = {
    title: 'Game/Game Button',
    decorators: [moduleMetadata({ imports: [LibGameButtonDirective] })],
    tags: ['autodocs'],
    argTypes: {
        variant: {
            control: 'inline-radio',
            options: ['primary', 'secondary', 'ghost'],
            description: 'Visual variant exposed as `data-variant`',
        },
    },
    args: { variant: 'primary' },
    render: (args) => ({
        props: args,
        // Game UI sits on the game-menu backdrop, and the button's default
        // text/border color is coupled to it (--lib-game-btn-color falls back
        // to --lib-game-menu-color, which retro fixes at white against its
        // dark panel). Rendering on the raw catalog page background is
        // unrepresentative and fails axe contrast in retro/light.
        template: `
            <div style="background: var(--lib-game-menu-bg, #1a1a2e); padding: 1.5rem; display: inline-block;">
                <button libGameBtn [variant]="variant">Confirm</button>
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibGameButtonDirective>;

export const Primary: Story = {};
export const Secondary: Story = { args: { variant: 'secondary' } };
export const Ghost: Story = { args: { variant: 'ghost' } };
