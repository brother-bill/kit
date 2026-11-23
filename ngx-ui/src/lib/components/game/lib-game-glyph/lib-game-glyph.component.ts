import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    InjectionToken,
    ViewEncapsulation,
    booleanAttribute,
    computed,
    inject,
    input,
    signal,
    type Signal,
} from '@angular/core';
import type { Observable } from 'rxjs';
import { injectOptionalTranslate } from '../../../providers/optional-translate';
import { LibGamepadService } from '../../../services/gamepad/lib-gamepad.service';
import { LibGamepadInputDevice, type LibGamepadDeviceFamily } from '../../../services/gamepad/lib-gamepad.types';
import type { LibGameGlyph, LibGameGlyphPosition } from './lib-game-glyph.tables';
import { libGameGlyphFace, libGameGlyphForButton, libGameGlyphForKey } from './lib-game-glyph.tables';

/**
 * Which device every `<lib-game-glyph>` under this injector draws for, when
 * the app knows better than `LibGamepadService.lastDevice`: a signal of the
 * device, or of null to draw no device-dependent glyph at all (a touch
 * player, for whom the control itself is the thing to press).
 *
 * pmd-online provides it from its own `InputDeviceService`, which tells a
 * real pad from its on-screen touch pad and sees touch, where the core
 * service's `lastDevice` sees neither. A glyph given `button` is drawn
 * whatever this says: it names a button, not the player's device.
 */
export const LIB_GAME_GLYPH_DEVICE = new InjectionToken<Signal<LibGamepadInputDevice | null>>('LIB_GAME_GLYPH_DEVICE');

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
 * - `keys` and `buttons`: a route given outright, for an app whose
 *   bindings do not live in `LibGamepadService` (pmd-online keeps its own
 *   map): the first key with the keyboard, the first button with a pad.
 *   Either one set wins over `action`.
 * - `button`: a pad button by index (`LibGamepadButton`), always drawn as
 *   a pad glyph in the current family, whatever the last device was: it
 *   names a button, and a button has no key. Wins over everything.
 * - `family`: the printing a pad glyph is drawn in, over the active pad's
 *   `deviceFamily`. For a pad that is not the hardware in hand: an app's
 *   on-screen touch pad lettered A/B/X/Y is `xbox` whatever pad was last
 *   plugged in, and with none at all the core service says `generic`,
 *   which draws a position diamond the on-screen buttons do not show.
 *
 * The device is `LibGamepadService.lastDevice`, unless the app provides
 * `LIB_GAME_GLYPH_DEVICE`. A face button carries `data-face` (south, east,
 * west, north: its slot, the same on every family), so an app can colour
 * it by position.
 *
 * **Accessible name.** Next to visible text that already says what it does
 * ("Ⓐ Confirm"), mark it `decorative` and it is hidden from assistive tech.
 * Otherwise it is an `img` named by `ariaLabel`, or by its built-in English
 * name ("A button", "Cross button", "Enter key") through the app's
 * ngx-translate when it has the key (`lib_game_glyph.*`; the library ships
 * no locale files).
 *
 * The look is `--ui-*` tokens, overridable per app with
 * `--lib-game-glyph-color`, `-bg`, `-border`, `-border-width`,
 * `-font-size`, `-size` (the box's height and least width, default 2em)
 * and `-padding-x` (a keycap's or pill's side padding, default 0.5em).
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
            min-width: var(--lib-game-glyph-size, 2em);
            height: var(--lib-game-glyph-size, 2em);
            padding: 0 var(--lib-game-glyph-padding-x, 0.5em);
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
        '[attr.data-face]': 'face()',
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

    /** Keyboard keys for an outright route: the first is drawn with the keyboard. Wins over `action`. */
    readonly keys = input<readonly string[] | null | undefined>(null);

    /** Pad buttons for an outright route: the first is drawn with a pad. Wins over `action`. */
    readonly buttons = input<readonly number[] | null | undefined>(null);

    /** The printing a pad glyph is drawn in; unset, the active pad's (`deviceFamily`). */
    readonly family = input<LibGamepadDeviceFamily | null | undefined>(null);

    /** The family pad glyphs are drawn in: `family`, else the active pad's. */
    private readonly padFamily = computed(() => this.family() ?? this.gamepad.deviceFamily());

    /** Overrides the built-in name. Ignored when `decorative`. */
    readonly ariaLabel = input<string>('');

    /** Next to visible text that says the same: hidden from assistive tech. */
    readonly decorative = input(false, { transform: booleanAttribute });

    protected readonly positions = POSITIONS;

    /** Bumped on language change so the translated name recomputes. */
    private readonly i18nVersion = signal(0);

    private readonly appDevice = inject(LIB_GAME_GLYPH_DEVICE, { optional: true });

    /** The device a device-dependent glyph is drawn for; null draws none. */
    private readonly device = computed<LibGamepadInputDevice | null>(() =>
        this.appDevice ? this.appDevice() : this.gamepad.lastDevice(),
    );

    /** What is drawn: a key, or a pad button by index. */
    private readonly shown = computed<{ key: string } | { button: number } | null>(() => {
        const button = this.button();
        if (button !== null && button !== undefined) return { button };
        const keys = this.keys();
        const buttons = this.buttons();
        const routed = !!keys?.length || !!buttons?.length;
        const mapping = routed ? null : this.actionMapping();
        if (!routed && !mapping) return null;
        const device = this.device();
        if (device === LibGamepadInputDevice.GAMEPAD) {
            const padButton = routed ? buttons?.[0] : mapping?.gamepad?.buttons?.[0];
            return padButton === undefined ? null : { button: padButton };
        }
        if (device === LibGamepadInputDevice.KEYBOARD) {
            const key = routed ? keys?.[0] : mapping?.keyboard?.[0];
            return key === undefined ? null : { key };
        }
        return null;
    });

    private readonly actionMapping = computed(() => {
        const action = this.action();
        return action ? this.gamepad.bindings().get(action) : undefined;
    });

    protected readonly glyph = computed<LibGameGlyph | null>(() => {
        const shown = this.shown();
        if (!shown) return null;
        return 'key' in shown
            ? libGameGlyphForKey(shown.key)
            : libGameGlyphForButton(shown.button, this.padFamily());
    });

    /** A face button's slot, for `data-face`. */
    protected readonly face = computed(() => {
        const shown = this.shown();
        return shown && 'button' in shown ? libGameGlyphFace(shown.button) : null;
    });

    /** The pad family a pad glyph is drawn for (null for a keycap or nothing). */
    protected readonly shownFamily = computed(() => {
        const glyph = this.glyph();
        return glyph && glyph.kind !== 'key' ? this.padFamily() : null;
    });

    protected readonly named = computed(() => !!this.glyph() && !this.decorative());

    protected readonly accessibleName = computed(() => {
        const override = this.ariaLabel();
        if (override) return override;
        const glyph = this.glyph();
        if (!glyph) return '';
        this.i18nVersion();
        if (typeof this.translate?.instant !== 'function') return glyph.name;
        const translated: unknown = this.translate.instant(glyph.nameKey, glyph.nameParams);
        return typeof translated === 'string' && translated && translated !== glyph.nameKey ? translated : glyph.name;
    });

    constructor() {
        if (this.translate) {
            const bump = () => this.i18nVersion.update(v => v + 1);
            // Each stream only if it is there: an app (or its specs) may hand
            // over a TranslateService stand-in with `instant` alone, and a
            // glyph must never be the thing that breaks a page over it.
            const streams: readonly (Partial<Pick<Observable<unknown>, 'subscribe'>> | undefined)[] = [
                this.translate.onLangChange as Observable<unknown> | undefined,
                this.translate.onTranslationChange as Observable<unknown> | undefined,
                this.translate.onDefaultLangChange as Observable<unknown> | undefined,
            ];
            const subs = streams.flatMap(stream =>
                typeof stream?.subscribe === 'function' ? [stream.subscribe(bump)] : [],
            );
            inject(DestroyRef).onDestroy(() => subs.forEach(s => s.unsubscribe()));
        }
    }
}
