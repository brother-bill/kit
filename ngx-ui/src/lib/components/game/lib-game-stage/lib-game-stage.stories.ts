import { ChangeDetectionStrategy, Component, type ElementRef, afterNextRender, booleanAttribute, input, viewChild } from '@angular/core';
import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibGameStageDirective } from './lib-game-stage.directive';

/**
 * A stand-in game view: a frame and a stage canvas painted with a light half
 * and a dark half, so the ring is seen holding against both. Plain
 * `fillRect`s on whole pixels, so the picture is the same on every run.
 */
@Component({
    selector: 'lib-story-game-stage',
    changeDetection: ChangeDetectionStrategy.OnPush,
    standalone: true,
    imports: [LibGameStageDirective],
    template: `
        <div class="lib-game-stage-frame" style="width: 320px; height: 180px;">
            <canvas
                #canvas
                libGameStage
                [focusable]="focusable()"
                width="320"
                height="180"
                style="width: 100%; height: 100%;"
                role="img"
                aria-label="A yard, pale sand on the left and a dark pond on the right"
                data-stage></canvas>
        </div>
    `,
})
class StoryGameStageComponent {
    readonly focusable = input(true, { transform: booleanAttribute });
    private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

    constructor() {
        afterNextRender(() => {
            const context = this.canvas().nativeElement.getContext('2d');
            if (!context) return;
            context.fillStyle = '#f2ead8';
            context.fillRect(0, 0, 160, 180);
            context.fillStyle = '#d8c9a3';
            context.fillRect(40, 40, 80, 100);
            context.fillStyle = '#10243a';
            context.fillRect(160, 0, 160, 180);
            context.fillStyle = '#2a4d6e';
            context.fillRect(200, 40, 80, 100);
        });
    }
}

/**
 * `libGameStage` makes a `<canvas>` a game view the player steers: it binds
 * `tabindex` (0, or -1 with `[focusable]="false"`) and wears the stage ring:
 * on `:focus` (so a pad's `element.focus()` paints it), two-tone, a light
 * band at the edge over a dark band inside it, so it holds 3:1 against any
 * picture, and `Highlight` over `Canvas` under forced colors.
 *
 * The canvas's parent wears `lib-game-stage-frame` and is the canvas's box:
 * a canvas paints over its own inset shadow, so the frame draws the dark
 * band. Tokens: `--lib-game-ring-stage-width`, `-light`, `-dark`.
 */
const meta: Meta<StoryGameStageComponent> = {
    title: 'Game/Game Stage',
    component: StoryGameStageComponent,
    decorators: [moduleMetadata({ imports: [StoryGameStageComponent] })],
    tags: ['autodocs'],
    render: args => ({
        props: args,
        template: `<lib-story-game-stage [focusable]="focusable" />`,
    }),
    args: { focusable: true },
};

export default meta;
type Story = StoryObj<StoryGameStageComponent>;

/** Focused from code, as a pad focuses it: the ring paints without a key press. */
export const ProgrammaticFocus: Story = {
    play: async ({ canvasElement }) => {
        const { expect } = await import('storybook/test');
        const stage = canvasElement.querySelector<HTMLCanvasElement>('[data-stage]')!;
        await expect(stage.getAttribute('tabindex')).toBe('0');
        stage.focus();
        await expect(getComputedStyle(stage).outlineStyle).toBe('solid');
        await expect(getComputedStyle(stage).outlineWidth).toBe('3px');
        await expect(getComputedStyle(stage).outlineOffset).toBe('-3px');
        const band = getComputedStyle(stage.parentElement!, '::after');
        await expect(band.borderTopStyle).toBe('solid');
        await expect(band.borderTopWidth).toBe('3px');
        await expect(band.top).toBe('3px');
    },
};
