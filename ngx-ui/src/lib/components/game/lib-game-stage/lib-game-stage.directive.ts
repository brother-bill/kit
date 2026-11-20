import { Directive, ElementRef, afterNextRender, booleanAttribute, computed, inject, input, isDevMode } from '@angular/core';

/** The class the stage's parent wears; it draws the ring's dark half. */
export const LIB_GAME_STAGE_FRAME_CLASS = 'lib-game-stage-frame';

/**
 * A game view that takes keyboard and pad focus: a `<canvas>` a player
 * steers (an editor's cursor, a board) rather than a picture they look at.
 *
 * It binds the host's `tabindex`: 0 while `focusable` (the default), -1 when
 * not (a walk mode whose keys go elsewhere), so the template never writes a
 * raw `tabindex`. -1 still lets script focus it.
 *
 * The focus ring is the library's, not the app's. `game-focus-ring()` skips
 * every `canvas`, because a picture is not a cursor; a stage is one, so it
 * wears its own ring (`_game-stage.scss`, in both looks):
 *
 * - on `:focus`, not `:focus-visible`, so a pad's `element.focus()` paints
 *   it exactly as Tab does;
 * - two-tone, a light band at the canvas edge over a dark band inside it
 *   (`--lib-game-ring-stage-*`), so one of the two holds 3:1 against
 *   whatever the picture behind it is (WCAG 2.4.7, 1.4.11);
 * - inset, so a clipping ancestor cannot cut it off;
 * - `Highlight` over `Canvas` under forced colors.
 *
 * A canvas paints its picture over its own background and inset shadow, so
 * only its outline can draw over the picture. The light band is that
 * outline; the dark band is drawn by the stage's PARENT, which must wear
 * `lib-game-stage-frame` and be exactly the canvas's box (the canvas fills
 * it). The frame is made a containing block (`position: relative`, unless
 * the app positions it already) and draws the band in its `::after`, so it
 * must not use its own `::after`. A stage without one warns in dev mode.
 *
 * The directive gives no role or name: the template says what the stage is
 * (`role="img"` with an `aria-label` describing the scene, say, plus
 * `aria-describedby` for its controls and `aria-keyshortcuts`).
 *
 * @example
 * ```html
 * <div class="lib-game-stage-frame">
 *     <canvas libGameStage [focusable]="!walk()" role="img" [attr.aria-label]="description()"></canvas>
 * </div>
 * ```
 */
@Directive({
    selector: 'canvas[libGameStage]',
    standalone: true,
    host: {
        class: 'lib-game-stage',
        '[attr.tabindex]': 'tabindex()',
    },
})
export class LibGameStageDirective {
    /** In the tab order (`tabindex="0"`); false takes it out (`-1`). */
    readonly focusable = input(true, { transform: booleanAttribute });

    protected readonly tabindex = computed(() => (this.focusable() ? 0 : -1));

    constructor() {
        const host = inject<ElementRef<HTMLCanvasElement>>(ElementRef).nativeElement;
        if (isDevMode()) {
            afterNextRender(() => {
                if (!host.parentElement?.classList.contains(LIB_GAME_STAGE_FRAME_CLASS)) {
                    console.warn(
                        `libGameStage: the canvas's parent needs the "${LIB_GAME_STAGE_FRAME_CLASS}" class, ` +
                            'or its focus ring has no dark half and can vanish against a light picture.',
                        host,
                    );
                }
            });
        }
    }
}
