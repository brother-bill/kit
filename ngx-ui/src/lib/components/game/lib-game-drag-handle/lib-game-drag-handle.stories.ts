import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibGameButtonDirective } from '../lib-game-button/lib-game-button.directive';
import type { LibGameDragDelta, LibGameDragEnd } from './lib-game-drag-handle.directive';
import { LibGameDragHandleDirective } from './lib-game-drag-handle.directive';

interface Box {
    x: number;
    y: number;
    width: number;
    height: number;
}

const STAGE = { width: 560, height: 320 };
const MIN = { width: 160, height: 96 };

/**
 * A chat log a player can move and resize: the consumer owns the geometry
 * and the clamping, the handles only report movement.
 */
@Component({
    selector: 'lib-story-drag-panel',
    standalone: true,
    imports: [LibGameButtonDirective, LibGameDragHandleDirective],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div
            style="position: relative; overflow: hidden; border-radius: 8px;
                   background: repeating-linear-gradient(45deg, #2e4a3a 0 18px, #355443 18px 36px);"
            [style.width.px]="stage.width"
            [style.height.px]="stage.height">
            <section
                aria-label="Chat log"
                style="position: absolute; display: grid; grid-template-rows: auto 1fr; box-sizing: border-box;
                       background: var(--lib-game-menu-bg, #1a1a2e); color: var(--lib-game-menu-color, #ffffff);
                       border-radius: 6px;"
                [style.left.px]="box().x"
                [style.top.px]="box().y"
                [style.width.px]="box().width"
                [style.height.px]="box().height">
                <header style="display: flex; align-items: center; gap: 0.5rem; padding: 0.25rem;">
                    <button
                        type="button"
                        libGameBtn
                        variant="ghost"
                        libGameDragHandle
                        (dragStart)="begin()"
                        (dragMove)="move($event)"
                        (dragEnd)="end($event)">
                        <span aria-hidden="true">✥</span>
                    </button>
                    <span>Chat</span>
                </header>
                <p style="margin: 0; padding: 0.5rem;">Mew: anyone up for a dungeon?</p>
                <button
                    type="button"
                    libGameBtn
                    variant="ghost"
                    libGameDragHandle
                    mode="resize"
                    aria-label="Resize chat log"
                    style="position: absolute; right: 0; bottom: 0;"
                    (dragStart)="begin()"
                    (dragMove)="resize($event)"
                    (dragEnd)="end($event)">
                    <span aria-hidden="true">◢</span>
                </button>
            </section>
        </div>
        <p role="status" style="margin: 0.5rem 0 0;">{{ status() }}</p>
    `,
})
class StoryDragPanelComponent {
    protected readonly stage = STAGE;
    protected readonly box = signal<Box>({ x: 24, y: 24, width: 240, height: 140 });
    protected readonly status = signal('Click a handle (or press Enter, or A) to grab it.');
    private start: Box = this.box();

    protected begin(): void {
        this.start = this.box();
    }

    protected move({ dx, dy }: LibGameDragDelta): void {
        const { width, height } = this.start;
        this.box.set({
            ...this.start,
            x: clamp(this.start.x + dx, 0, STAGE.width - width),
            y: clamp(this.start.y + dy, 0, STAGE.height - height),
        });
    }

    protected resize({ dx, dy }: LibGameDragDelta): void {
        const { x, y } = this.start;
        this.box.set({
            ...this.start,
            width: clamp(this.start.width + dx, MIN.width, STAGE.width - x),
            height: clamp(this.start.height + dy, MIN.height, STAGE.height - y),
        });
    }

    protected end({ committed }: LibGameDragEnd): void {
        if (!committed) this.box.set(this.start);
        this.status.set(committed ? 'Placed.' : 'Put back.');
    }
}

function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}

/**
 * `[libGameDragHandle]` goes on a `<button libGameBtn>` and turns it into a
 * move or resize handle for a game panel. It reports movement only
 * (`dragStart`, `dragMove` with `{dx, dy}` since the start, `dragEnd` with
 * `{committed}`); the panel owns its geometry and clamping.
 *
 * - **Pointer**: drag past a small threshold; a press that does not move
 *   is a click.
 * - **Keyboard**: arrow keys move by `step` (8 px), Shift by `largeStep`
 *   (32 px). Escape cancels a drag.
 * - **Grab mode**: a click, Enter, Space or a pad's A toggles it
 *   (`aria-pressed`). While grabbed the d-pad and left stick nudge, with
 *   repeat; A or Enter drops, B or Escape puts it back.
 *
 * The default name is "Move panel" or "Resize panel"; an `aria-label`
 * overrides it.
 */
const meta: Meta<StoryDragPanelComponent> = {
    title: 'Game/Game Drag Handle',
    component: StoryDragPanelComponent,
    decorators: [moduleMetadata({ imports: [StoryDragPanelComponent] })],
    tags: ['autodocs'],
    // No committed VRT baseline yet: it is captured in the canonical
    // container (scripts/vrt-in-container.sh update, or vrt.yml with
    // update_baselines=true), and this opt-out comes off with it.
    parameters: { vrt: { disable: true } },
    render: () => ({ template: `<lib-story-drag-panel />` }),
};

export default meta;
type Story = StoryObj<StoryDragPanelComponent>;

export const MoveAndResize: Story = {};
