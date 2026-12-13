import { ChangeDetectionStrategy, Component, computed, input, numberAttribute } from '@angular/core';

/** Above this a count reads "99+": a count is a nudge, not a ledger. */
export const LIB_GAME_COUNT_MAX = 99;

/**
 * The text `<lib-game-count>` shows for `count`: the whole number, `99+`
 * above `LIB_GAME_COUNT_MAX`, and '' at 0, below 0 or for a value that is
 * not a finite number, where no badge is drawn.
 */
export function libGameCountText(count: number): string {
    if (!Number.isFinite(count) || count <= 0) return '';
    return count > LIB_GAME_COUNT_MAX ? `${LIB_GAME_COUNT_MAX}+` : String(Math.floor(count));
}

/**
 * A count of things waiting on the player (friend requests, unread chat
 * lines), drawn as a small framed pill beside or on the corner of the
 * control it belongs to. Nothing is drawn at 0; above 99 it reads "99+".
 *
 * **What a screen reader hears.** The badge is `aria-hidden`. The control it
 * sits on says the count in words in its own accessible name ("Friends, 2
 * requests waiting", "Open chat, 3 unread"), the EXACT count even past 99.
 * The badge's bare number would give the number without its meaning, so a
 * host that carries a badge must name the count itself.
 *
 * **Never color alone** (WCAG 1.4.1): the count is text, in a framed pill.
 *
 * **Size.** In `em` off its host's font, so it scales with the text it sits
 * beside, never under `--lib-game-count-text-floor` (12px by default: set it
 * to the app's smallest readable HUD text). The line box is explicit (never
 * `normal`, which a pixel font re-rounds at every size) and the numerals are
 * centered in it. Real px appear only as floors and the pill's round end.
 *
 * **Placement** is the host's: the component is an `inline-flex` box, so an
 * app positions it with a class on the element (`position: absolute` over a
 * button's corner, or in a row's flow).
 *
 * **Tokens** (the defaults are a gold pill, dark numerals, near-black frame;
 * the app sets them to its own, and holds their contrast: the numerals 4.5:1
 * on the fill, the fill 3:1 on what it sits on):
 *
 *   --lib-game-count-bg            the fill
 *   --lib-game-count-color         the numerals
 *   --lib-game-count-border-color  the frame, and the lift under the pill
 *   --lib-game-count-font-family   (default --ui-font-family, else inherit)
 *   --lib-game-count-text-floor    the least font size (default 12px)
 *
 * @example
 * ```html
 * <button libGameBtn [attr.aria-label]="'Friends, ' + requests() + ' requests waiting'">
 *     Friends <lib-game-count [count]="requests()" />
 * </button>
 * ```
 */
@Component({
    selector: 'lib-game-count',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { 'aria-hidden': 'true' },
    template: `
        @if (text(); as text) {
            <span class="lib-game-count">{{ text }}</span>
        }
    `,
    styles: `
        :host {
            display: inline-flex;
            flex: none;
            align-items: center;
            pointer-events: none;
        }

        .lib-game-count {
            box-sizing: border-box;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-width: 1.6em;
            height: 1.6em;
            padding: 0 0.4em;
            border-radius: 999px;
            border: max(1px, 0.1em) solid var(--lib-game-count-border-color, #060a16);
            background: var(--lib-game-count-bg, #ffd76a);
            color: var(--lib-game-count-color, #1a1d3a);
            /* A lift off whatever is under it, in the frame's color. */
            box-shadow: 0 0.08em 0 var(--lib-game-count-border-color, #060a16);
            font-family: var(--lib-game-count-font-family, var(--ui-font-family, inherit));
            font-size: max(var(--lib-game-count-text-floor, 12px), 0.75em);
            font-weight: normal;
            line-height: 1;
            font-variant-numeric: tabular-nums;
            letter-spacing: 0;
            text-shadow: none;
            white-space: nowrap;
        }
    `,
})
export class LibGameCountComponent {
    /** How many things are waiting. 0 (or less) draws nothing. */
    readonly count = input(0, { transform: numberAttribute });

    protected readonly text = computed(() => libGameCountText(this.count()));
}
