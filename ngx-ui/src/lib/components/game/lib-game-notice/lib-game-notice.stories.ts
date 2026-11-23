import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibGameNoticeComponent } from './lib-game-notice.component';

/** A busy, bright game view: the notice has to read over it with no themed page around it. */
const SCENE =
    'box-sizing: border-box; width: 560px; max-width: 100%; padding: 24px;' +
    ' background: repeating-linear-gradient(45deg, #9ccc65 0 18px, #f8f0a0 18px 36px); font-size: 18px;';

/**
 * `lib-game-notice` is a game-styled notice strip: a short message a game
 * puts over its own view (the servers are slow, a session was lost). It
 * states its own panel, text color and font, so it reads over any scene on
 * a page that sets none of them. `warn` and `error` are `role="alert"`,
 * `info` a polite status. With `dismissible`, a game button emits
 * `dismissed` and the host removes the notice.
 *
 * Its box lets clicks through to the game; its actions and the dismiss
 * button take them. Sizes are `em`, so it follows the host's font size.
 */
const meta: Meta<LibGameNoticeComponent> = {
    title: 'Game/Game Notice',
    decorators: [moduleMetadata({ imports: [LibGameNoticeComponent] })],
    tags: ['autodocs'],
    // No committed VRT baselines yet: they are captured in the canonical
    // container (scripts/vrt-in-container.sh update, or vrt.yml with
    // update_baselines=true), and this opt-out comes off with them.
    parameters: { vrt: { disable: true } },
};

export default meta;
type Story = StoryObj<LibGameNoticeComponent>;

const notice = (tone: string, title: string, extra = ''): Story => ({
    render: () => ({
        props: { dismissed: () => undefined },
        template: `
        <div style="${SCENE}">
            <lib-game-notice tone="${tone}" ${extra} (dismissed)="dismissed()">
                <strong libGameNoticeTitle>${title}</strong>
                <span libGameNoticeDescription>Your adventure keeps going on this device.</span>
                <a libGameNoticeAction href="#status" target="_blank" rel="noopener">What's going on?</a>
            </lib-game-notice>
        </div>
    `,
    }),
});

export const Warn: Story = notice('warn', 'Connection to the game servers is slow, retrying');

export const Unreachable: Story = notice('error', "Can't reach the game servers, retrying");

export const Info: Story = notice('info', 'A new version is ready');

export const Dismissible: Story = notice(
    'warn',
    'Connection to the game servers is slow, retrying',
    'dismissible dismissLabel="Hide this notice"',
);
