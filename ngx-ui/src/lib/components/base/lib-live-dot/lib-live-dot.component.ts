import { ChangeDetectionStrategy, Component, ViewEncapsulation, computed, input } from '@angular/core';

/**
 * What a lamp can say. Deliberately five, not a free string: an operator learns
 * five colours, and the sixth is where a palette stops meaning anything.
 */
export type LibLiveDotState = 'nominal' | 'attention' | 'fault' | 'idle' | 'offline';

/**
 * Which lamp is allowed to move. `nominal` is the heartbeat (the default, and
 * the only motion until now); `fault` is the alarm, for a board where a down
 * service must pull the eye and a healthy one must not; `none` is a still
 * lamp in every state.
 */
export type LibLiveDotPulse = 'nominal' | 'fault' | 'none';

/**
 * A status lamp: one dot, one state, always with words.
 *
 * Built for operator surfaces where a row of machines or jobs has to be read at
 * a glance from across a room. By default `nominal` breathes slowly so a
 * healthy fleet still looks alive rather than frozen, and every other state is
 * still, because motion should mean something.
 *
 * ## Motion is a choice per surface, not per lamp
 *
 * `pulse` picks which state moves. A machine list wants the heartbeat
 * (`'nominal'`): the alive thing is the one that breathes. A services board
 * wants the alarm (`'fault'`): steady green is the resting state of a healthy
 * board, and the one red lamp has to be found from across the room, so it
 * pulses and nothing else does. `'none'` keeps every lamp still. Either loop
 * runs on `--ui-motion-loops`, so reduced motion stops it rather than
 * shortening it into a strobe.
 *
 * ## Colour is never the only channel
 *
 * `label` is required and is not decoration. WCAG 2.2 AA 1.4.1 forbids colour
 * as the sole carrier of meaning, and a bare coloured dot is the textbook
 * violation. Either the label renders beside the dot (`showLabel`, the default)
 * or it is read to assistive tech — there is no configuration where the meaning
 * exists only in the hue.
 *
 * ## The warm one means a human is required
 *
 * `attention` is the only warm state, and it is reserved for things that cannot
 * proceed without a person: an approval, a parked question, an unapproved
 * deploy. `fault` is a failure, which is not the same claim. Keeping those two
 * distinct is the difference between "look at this" and "do something".
 *
 * @example
 * ```html
 * <lib-live-dot state="nominal" label="temple-of-taha-wsl online" />
 * <lib-live-dot state="attention" label="2 waiting on you" />
 * ```
 */
@Component({
    selector: 'lib-live-dot',
    standalone: true,
    exportAs: 'libLiveDot',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <span
            class="lib-live-dot__lamp"
            [attr.data-state]="state()"
            [attr.data-pulse]="pulse()"
            aria-hidden="true"
        ></span>
        @if (showLabel()) {
            <span class="lib-live-dot__label">{{ label() }}</span>
        } @else {
            <span class="lib-live-dot__sr">{{ label() }}</span>
        }
    `,
    styles: `
        lib-live-dot {
            display: inline-flex;
            align-items: center;
            gap: 0.5em;
            line-height: 1.2;
        }

        .lib-live-dot__lamp {
            box-sizing: border-box;
            flex: none;
            width: 0.6em;
            height: 0.6em;
            border-radius: 50%;
            background: var(--lib-live-dot-color);
            box-shadow: 0 0 0 0.2em var(--lib-live-dot-halo);
        }

        /* One state per colour, and the halo is the same hue at low alpha so a
           lamp reads as lit rather than as a bordered circle. */
        .lib-live-dot__lamp[data-state='nominal'] {
            --lib-live-dot-color: var(--ui-primary);
            --lib-live-dot-halo: color-mix(in srgb, var(--ui-primary) 18%, transparent);
        }

        /* The heartbeat. Long, shallow, and mostly still: a lamp that pulses
           constantly is a distraction, one that never moves looks like a
           screenshot. */
        .lib-live-dot__lamp[data-state='nominal'][data-pulse='nominal'] {
            animation-name: lib-live-dot-beat;
            animation-duration: 3.4s;
            animation-timing-function: ease-in-out;
            animation-iteration-count: var(--ui-motion-loops, infinite);
        }

        .lib-live-dot__lamp[data-state='attention'] {
            --lib-live-dot-color: var(--ui-warn, var(--ui-tertiary));
            --lib-live-dot-halo: color-mix(in srgb, var(--ui-warn, var(--ui-tertiary)) 20%, transparent);
        }

        .lib-live-dot__lamp[data-state='fault'] {
            --lib-live-dot-color: var(--ui-error);
            --lib-live-dot-halo: color-mix(in srgb, var(--ui-error) 20%, transparent);
            --lib-live-dot-alarm: color-mix(in srgb, var(--ui-error) 45%, transparent);
        }

        /* The alarm. Faster than the heartbeat and never fully at rest, because
           it exists to be found: the halo swells in the error colour and
           brightens as it does. Still a loop, so reduced motion stops it. */
        .lib-live-dot__lamp[data-state='fault'][data-pulse='fault'] {
            animation-name: lib-live-dot-alarm;
            animation-duration: 1.6s;
            animation-timing-function: ease-in-out;
            animation-iteration-count: var(--ui-motion-loops, infinite);
        }

        .lib-live-dot__lamp[data-state='idle'] {
            --lib-live-dot-color: var(--ui-on-surface-variant);
            --lib-live-dot-halo: transparent;
        }

        /* Offline is the absence of a lamp, not another colour: an unlit socket
           reads as "nothing here" faster than any hue does. */
        .lib-live-dot__lamp[data-state='offline'] {
            --lib-live-dot-color: transparent;
            --lib-live-dot-halo: transparent;
            border: 1px solid var(--ui-outline);
        }

        @keyframes lib-live-dot-beat {
            0%,
            88%,
            100% {
                box-shadow: 0 0 0 0.2em var(--lib-live-dot-halo);
            }
            94% {
                box-shadow: 0 0 0 0.42em var(--lib-live-dot-halo);
            }
        }

        @keyframes lib-live-dot-alarm {
            0%,
            100% {
                box-shadow: 0 0 0 0.2em var(--lib-live-dot-halo);
            }
            50% {
                box-shadow: 0 0 0 0.5em var(--lib-live-dot-alarm);
            }
        }

        .lib-live-dot__sr {
            position: absolute;
            width: 1px;
            height: 1px;
            padding: 0;
            overflow: hidden;
            clip: rect(0, 0, 0, 0);
            white-space: nowrap;
            border: 0;
        }
    `,
})
export class LibLiveDotComponent {
    /** What the lamp is reporting. */
    readonly state = input.required<LibLiveDotState>();

    /**
     * What the lamp means, in words. Required: the colour alone would be a
     * 1.4.1 failure, and a lamp nobody can name is not a status.
     */
    readonly label = input.required<string>();

    /**
     * Render the label beside the lamp. Turn it off only where the surrounding
     * row already says the same thing in text — the label is still exposed to
     * assistive technology either way.
     */
    readonly showLabel = input(true, { transform: (v: boolean | string) => v !== false && v !== 'false' });

    /**
     * Which state moves: the `nominal` heartbeat (default), the `fault` alarm,
     * or `none`. Only the named state animates; the rest hold still.
     */
    readonly pulse = input<LibLiveDotPulse>('nominal');

    /** Convenience for consumers styling a row by state. */
    protected readonly isOffline = computed(() => this.state() === 'offline');
}
