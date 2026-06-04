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
        template: `<button libGameBtn [variant]="variant">Confirm</button>`,
    }),
};

export default meta;
type Story = StoryObj<LibGameButtonDirective>;

export const Primary: Story = {};
export const Secondary: Story = { args: { variant: 'secondary' } };
export const Ghost: Story = { args: { variant: 'ghost' } };
