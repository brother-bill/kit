import type { Meta, StoryObj } from '@storybook/angular';
import { LibSkeletonComponent } from './lib-skeleton.component';

/**
 * `lib-skeleton` draws the shape of content that has not arrived: `line`,
 * `block` or `roundel`, repeated `count` times. It is always `aria-hidden`;
 * announce loading once on the waiting region (`aria-busy="true"`). The pulse
 * runs on `--ui-motion-loops`, so reduced motion stops it rather than
 * shortening it.
 */
const meta: Meta<LibSkeletonComponent> = {
    title: 'Base/Skeleton',
    component: LibSkeletonComponent,
    tags: ['autodocs'],
    parameters: {
        // The bones pulse; a pixel diff of a mid-animation frame is noise.
        vrt: { disable: true },
    },
    argTypes: {
        shape: { control: 'inline-radio', options: ['line', 'block', 'roundel'] },
        count: { control: { type: 'number', min: 1, max: 8 } },
        width: { control: 'text' },
        height: { control: 'text' },
    },
    args: { shape: 'line', count: 3 },
};

export default meta;
type Story = StoryObj<LibSkeletonComponent>;

export const Lines: Story = {};

/** The list-row pattern: a roundel beside a line, repeated. */
export const ListRows: Story = {
    render: () => ({
        template: `
            <div aria-busy="true" style="display: grid; gap: 0.75rem; max-width: 24rem;">
                @for (i of [0, 1, 2]; track i) {
                    <div style="display: flex; align-items: center; gap: 0.75rem;">
                        <lib-skeleton shape="roundel" />
                        <lib-skeleton shape="line" />
                    </div>
                }
            </div>
        `,
    }),
};

export const Blocks: Story = {
    args: { shape: 'block', count: 2, height: '6rem' },
};
