import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    ViewEncapsulation,
    booleanAttribute,
    computed,
    inject,
    input,
    signal,
} from '@angular/core';
import { injectOptionalTranslate } from '../../../providers/optional-translate';
import { LibGamepadService } from '../../../services/gamepad/lib-gamepad.service';
import { LibGamepadInputDevice } from '../../../services/gamepad/lib-gamepad.types';
import type { LibGameGlyph, LibGameGlyphPosition } from './lib-game-glyph.tables';
import { libGameGlyphForButton, libGameGlyphForKey } from './lib-game-glyph.tables';

/** Drawing order of a `generic` face button's four dots (a diamond, in a 3×3 grid). */
const POSITIONS: readonly LibGameGlyphPosition[] = ['north', 'west', 'east', 'south'];

/**
 * The glyph for an input on the player's current device: a keycap with
 * the keyboard, the pad's own printed button with a gamepad.
 *
 * - `action`: a name registered with `LibGamepadService`. With
 *   `lastDevice` = keyboard it shows the action's first bound key (Enter,
 *   Esc, ↑); with a gamepad, its first bound button as the active pad's
 *   `deviceFamily` prints it (Xbox A/B/X/Y, PlayStation ✕/○/□/△, Nintendo
 *   B/A/Y/X by position, a positional diamond on an unknown pad). It reads
 *   the service's `bindings`, so a remap shows up at once. Nothing bound
 *   for the current device: it renders nothing (the host is `hidden`).
 * - `button`: a pad button by index (`LibGamepadButton`), always drawn as
 *   a pad glyph in the current family, whatever the last device was: it
 *   names a button, and a button has no key.
 *
 * **Accessible name.** Next to visible text that already says what it does
 * ("Ⓐ Confirm"), mark it `decorative` and it is hidden from assistive tech.
 * Otherwise it is an `img` named by `ariaLabel`, or by its built-in English
 * name ("A button", "Cross button", "Enter key") through the app's
 * ngx-translate when it has the key (`lib_game_glyph.*`; the library ships
 * no locale files).
 *
 * The look is `--ui-*` tokens, overridable per app with
 * `--lib-game-glyph-color`, `-bg`, `-border` and `-font-size`.
 *
 * @example
 * ```html
 * <button libGameBtn><lib-game-glyph action="confirm" decorative /> Confirm</button>
 * <p>Press <lib-game-glyph [button]="LibGamepadButton.START" /> to join.</p>
 * ```
 */
@Component({
    selector: 'lib-game-glyph',
    template: `
        @if (glyph(); as g) {
            @if (g.position) {
                <span class="lib-game-glyph__diamond">
                    @for (p of positions; track p) {
                        <span
                            class="lib-game-glyph__dot"
                            [attr.data-position]="p"
                            [class.lib-game-glyph__dot--on]="p === g.position"
                        ></span>
                    }
                </span>
            } @else {
                {{ g.label }}
            }
        }
    `,
    styles: `
        .lib-game-glyph {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            box-sizing: border-box;
            min-width: 2em;
            height: 2em;
            padding: 0 0.5em;
            vertical-align: middle;
            font-size: var(--lib-game-glyph-font-size, 0.875em);
            font-weight: 700;
            line-height: 1;
            white-space: nowrap;
            color: var(--lib-game-glyph-color, var(--ui-on-surface));
            background: var(--lib-game-glyph-bg, var(--ui-surface-container-highest));
            border: var(--lib-game-glyph-border-width, 1px) solid var(--lib-game-glyph-border, var(--ui-outline));
            border-radius: 0.3em;
        }

        .lib-game-glyph[hidden] {
            display: none;
        }

        .lib-game-glyph[data-kind='face'] {
            padding: 0;
            border-radius: 50%;
        }

        .lib-game-glyph[data-kind='shoulder'],
        .lib-game-glyph[data-kind='system'] {
            border-radius: 1em;
        }

        .lib-game-glyph[data-kind='dpad'] {
            padding: 0;
            border-radius: 0.15em;
        }

        .lib-game-glyph__diamond {
            display: grid;
            grid-template: repeat(3, 0.4em) / repeat(3, 0.4em);
            place-items: center;
        }

        .lib-game-glyph__dot {
            box-sizing: border-box;
            width: 0.36em;
            height: 0.36em;
            border: max(1px, 0.07em) solid currentColor;
            border-radius: 50%;
        }

        .lib-game-glyph__dot[data-position='north'] { grid-area: 1 / 2; }
        .lib-game-glyph__dot[data-position='west'] { grid-area: 2 / 1; }
        .lib-game-glyph__dot[data-position='east'] { grid-area: 2 / 3; }
        .lib-game-glyph__dot[data-position='south'] { grid-area: 3 / 2; }

        .lib-game-glyph__dot--on {
            background: currentColor;
        }

        /* Retro: pixel corners and a chunkier edge; a face button stays round. */
        .look-retro .lib-game-glyph {
            border-width: var(--lib-game-glyph-border-width, 2px);
            border-radius: 0;
        }

        .look-retro .lib-game-glyph[data-kind='face'] {
            border-radius: 50%;
        }

        @media (forced-colors: active) {
            .lib-game-glyph {
                border-color: CanvasText;
            }

            .lib-game-glyph__dot--on {
                forced-color-adjust: none;
                background: CanvasText;
                border-color: CanvasText;
            }
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        class: 'lib-game-glyph',
        '[attr.hidden]': "glyph() ? null : ''",
        '[attr.data-kind]': 'glyph()?.kind ?? null',
        '[attr.data-family]': 'shownFamily()',
        '[attr.role]': "named() ? 'img' : null",
        '[attr.aria-label]': 'named() ? accessibleName() : null',
        '[attr.aria-hidden]': "glyph() && decorative() ? 'true' : null",
    },
})
export class LibGameGlyphComponent {
    private readonly gamepad = inject(LibGamepadService);
    private readonly translate = injectOptionalTranslate();

    /** A registered action: its first binding on the current device. */
    readonly action = input<string | null | undefined>(null);

    /** A pad button index (`LibGamepadButton`), drawn for the current pad family. Wins over `action`. */
    readonly button = input<number | null | undefined>(null);

    /** Overrides the built-in name. Ignored when `decorative`. */
    readonly ariaLabel = input<string>('');

    /** Next to visible text that says the same: hidden from assistive tech. */
    readonly decorative = input(false, { transform: booleanAttribute });

    protected readonly positions = POSITIONS;

    /** Bumped on language change so the translated name recomputes. */
    private readonly i18nVersion = signal(0);

    protected readonly glyph = computed<LibGameGlyph | null>(() => {
        const button = this.button();
        if (button !== null && button !== undefined) {
            return libGameGlyphForButton(button, this.gamepad.deviceFamily());
        }
        const action = this.action();
        const mapping = action ? this.gamepad.bindings().get(action) : undefined;
        if (!mapping) return null;
        if (this.gamepad.lastDevice() === LibGamepadInputDevice.GAMEPAD) {
            const padButton = mapping.gamepad?.buttons?.[0];
            return padButton === undefined ? null : libGameGlyphForButton(padButton, this.gamepad.deviceFamily());
        }
        const key = mapping.keyboard?.[0];
        return key === undefined ? null : libGameGlyphForKey(key);
    });

    /** The pad family a pad glyph is drawn for (null for a keycap or nothing). */
    protected readonly shownFamily = computed(() => {
        const glyph = this.glyph();
        return glyph && glyph.kind !== 'key' ? this.gamepad.deviceFamily() : null;
    });

    protected readonly named = computed(() => !!this.glyph() && !this.decorative());

    protected readonly accessibleName = computed(() => {
        const override = this.ariaLabel();
        if (override) return override;
        const glyph = this.glyph();
        if (!glyph) return '';
        this.i18nVersion();
        if (!this.translate) return glyph.name;
        const translated: unknown = this.translate.instant(glyph.nameKey, glyph.nameParams);
        return typeof translated === 'string' && translated && translated !== glyph.nameKey ? translated : glyph.name;
    });

    constructor() {
        if (this.translate) {
            const bump = () => this.i18nVersion.update(v => v + 1);
            const subs = [
                this.translate.onLangChange.subscribe(bump),
                this.translate.onTranslationChange.subscribe(bump),
                this.translate.onDefaultLangChange.subscribe(bump),
            ];
            inject(DestroyRef).onDestroy(() => subs.forEach(s => s.unsubscribe()));
        }
    }
}
