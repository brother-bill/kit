import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibResizableDirective } from './lib-resizable.directive';

/**
 * `[libResizable]` appends a draggable (and keyboard-operable) resize handle to
 * its host and mutates the host width between `minWidth` and `maxWidth`. The
 * handle is `role="separator"` with an `aria-label`, so it is accessible by
 * default. Drag the right edge, or focus it and use Arrow keys (Shift for big
 * steps).
 */
const meta: Meta<LibResizableDirective> = {
    title: 'Base/Resizable',
    decorators: [moduleMetadata({ imports: [LibResizableDirective] })],
    tags: ['autodocs'],
    argTypes: {
        side: { control: 'inline-radio', options: ['left', 'right'] },
        minWidth: { control: 'number' },
        maxWidth: { control: 'number' },
        disabled: { control: 'boolean' },
    },
    args: {
        side: 'right',
        minWidth: 160,
        maxWidth: 480,
        disabled: false,
    },
    render: (args) => ({
        props: args,
        template: `
            <div
                libResizable
                [side]="side"
                [minWidth]="minWidth"
                [maxWidth]="maxWidth"
                [disabled]="disabled"
                style="position: relative; width: 280px; height: 160px; padding: 16px; box-sizing: border-box; background: var(--ui-surface-variant, #eee); border-radius: 8px;">
                Resizable panel — drag the edge or focus the handle and press Arrow keys.
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibResizableDirective>;

export const RightHandle: Story = {};
export const LeftHandle: Story = { args: { side: 'left' } };
