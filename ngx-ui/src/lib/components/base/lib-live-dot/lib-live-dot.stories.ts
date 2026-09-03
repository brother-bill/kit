import type { Meta, StoryObj } from '@storybook/angular';
import { LibLiveDotComponent } from './lib-live-dot.component';

/**
 * A status lamp: one dot, one state, always with words.
 *
 * `nominal` breathes slowly so a healthy fleet still looks alive; every other
 * state is still, because motion should mean something. The heartbeat runs on
 * `--ui-motion-loops`, so reduced motion **stops** it rather than speeding it
 * up — a 1ms infinite pulse would be a strobe, which is a seizure risk and
 * strictly worse than the animation it replaced.
 *
 * `label` is required. There is no configuration in which the meaning lives
 * only in the colour (WCAG 2.2 AA 1.4.1); either the label renders or it is
 * read to assistive tech.
 *
 * **`attention` is the only warm state**, reserved for things that cannot
 * proceed without a person. `fault` is a failure, which is a different claim.
 */
const meta: Meta<LibLiveDotComponent> = {
    title: 'Instrument/Live dot',
    component: LibLiveDotComponent,
    tags: ['autodocs'],
    argTypes: {
        state: {
            control: 'select',
            options: ['nominal', 'attention', 'fault', 'idle', 'offline'],
        },
    },
};

export default meta;
type Story = StoryObj<LibLiveDotComponent>;

export const Nominal: Story = {
    args: { state: 'nominal', label: 'temple-of-taha-wsl online' },
    parameters: {
        // The lamp breathes; a pixel diff of a mid-animation frame is noise.
        vrt: { disable: true },
    },
};

/** Every state, as an operator would meet them in a machine list. */
export const AllStates: Story = {
    parameters: { vrt: { disable: true } },
    render: () => ({
        template: `
            <div style="display: grid; gap: 0.75rem; font: var(--ui-body-medium);">
                <lib-live-dot state="nominal" label="temple-of-taha-wsl · online" />
                <lib-live-dot state="attention" label="2 waiting on you" />
                <lib-live-dot state="fault" label="brobot-mc1 · last job failed" />
                <lib-live-dot state="idle" label="temple-of-taha-win · idle" />
                <lib-live-dot state="offline" label="brobot-mc1 · offline 4m" />
            </div>
        `,
        moduleMetadata: { imports: [LibLiveDotComponent] },
    }),
};

/**
 * With the label hidden, for a dense row that already names the machine in its
 * own column. The label is still read aloud — only its rendering changes.
 */
export const LabelForScreenReadersOnly: Story = {
    args: { state: 'nominal', label: 'Online', showLabel: false },
    parameters: { vrt: { disable: true } },
};

/**
 * The same lamps inside `data-ui-motion="reduced"`. The heartbeat does not run
 * at all here, which is the correct answer for an ambient loop.
 */
export const ReducedMotion: Story = {
    render: () => ({
        template: `
            <div data-ui-motion="reduced" style="display: grid; gap: 0.75rem; font: var(--ui-body-medium);">
                <lib-live-dot state="nominal" label="temple-of-taha-wsl · online" />
                <lib-live-dot state="attention" label="2 waiting on you" />
            </div>
        `,
        moduleMetadata: { imports: [LibLiveDotComponent] },
    }),
};
