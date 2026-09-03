import { DOCUMENT } from '@angular/common';
import {
    Injectable,
    computed,
    effect,
    inject,
    signal,
    type Signal,
    type WritableSignal,
} from '@angular/core';

/**
 * Duration tokens, by the job they do. Mirrors `--ui-motion-duration-*` in
 * `styles/_motion.scss` — the SCSS partial is the source of truth for the
 * values, and this service reads them back off the DOM rather than repeating
 * them, so an app that overrides a token gets the override in JS too.
 */
export type LibMotionDuration = 'instant' | 'quick' | 'base' | 'slow' | 'deliberate';

/** Easing tokens. Mirrors `--ui-motion-ease-*`. */
export type LibMotionEasing = 'standard' | 'enter' | 'exit' | 'emphasis' | 'spring';

/** Fallbacks used when the stylesheet has not loaded, or under SSR. */
const FALLBACK_MS: Record<LibMotionDuration, number> = {
    instant: 80,
    quick: 140,
    base: 220,
    slow: 320,
    deliberate: 480,
};

const FALLBACK_EASE: Record<LibMotionEasing, string> = {
    standard: 'cubic-bezier(0.2, 0, 0, 1)',
    enter: 'cubic-bezier(0.05, 0.7, 0.1, 1)',
    exit: 'cubic-bezier(0.3, 0, 0.8, 0.15)',
    emphasis: 'cubic-bezier(0.3, 0, 0, 1)',
    spring: 'cubic-bezier(0.3, 0, 0, 1)',
};

/**
 * Class that switches motion off for everything inside it. Also settable per
 * component via `data-ui-motion="reduced"` — see `styles/_motion.scss`.
 */
export const LIB_MOTION_REDUCED_CLASS = 'ui-motion-reduced';

/**
 * The JS half of the motion system.
 *
 * **CSS transitions do not need this service.** They read `--ui-motion-*`
 * directly and are switched off by the cascade — that is the whole point of
 * making durations tokens. This service exists for the cases CSS cannot cover:
 * the Web Animations API, which takes numbers rather than custom properties,
 * and anything that has to *know* whether motion is on (skipping a scroll
 * animation, choosing a different affordance).
 *
 * ```ts
 * private readonly motion = inject(LibMotionService);
 *
 * this.motion.animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 'enter' });
 * ```
 *
 * `animate()` still runs when motion is reduced — at 1ms, so the element lands
 * in its final state and `finished` still resolves. Code that awaits an
 * animation must not hang for the users who asked for less motion.
 */
@Injectable({ providedIn: 'root' })
export class LibMotionService {
    private readonly document = inject(DOCUMENT);
    private readonly view = this.document.defaultView;

    /**
     * The user's OS-level setting. Live: it tracks changes without a reload,
     * which matters because people toggle this while a page is open.
     */
    readonly prefersReduced: Signal<boolean>;

    /**
     * App-level opt-out, for a settings toggle of your own. Setting this also
     * puts {@link LIB_MOTION_REDUCED_CLASS} on the document element, so CSS
     * transitions honour it too — one switch, both worlds.
     *
     * It cannot switch motion back *on* against the user's OS preference, and
     * that asymmetry is deliberate.
     */
    readonly disabled: WritableSignal<boolean> = signal(false);

    /** `true` when animation should actually play. */
    readonly enabled: Signal<boolean>;

    constructor() {
        // Guarded on the function, not on `view`: jsdom and some SSR shims
        // provide a window object without matchMedia.
        const query =
            typeof this.view?.matchMedia === 'function'
                ? this.view.matchMedia('(prefers-reduced-motion: reduce)')
                : null;

        if (query) {
            const reduced = signal(query.matches);
            query.addEventListener('change', event => reduced.set(event.matches));
            this.prefersReduced = reduced.asReadonly();
        } else {
            // SSR, or a test environment without matchMedia. Assume the user has
            // no preference; the client picks up the real answer on hydration.
            this.prefersReduced = signal(false).asReadonly();
        }

        this.enabled = computed(() => !this.prefersReduced() && !this.disabled());

        effect(() => {
            this.document.documentElement.classList.toggle(
                LIB_MOTION_REDUCED_CLASS,
                this.disabled(),
            );
        });
    }

    /**
     * Resolve a duration token to milliseconds.
     *
     * Pass `context` when the element might sit inside a subtree that switched
     * motion off — the token is resolved against that element, not the document,
     * so a locally reduced subtree reports its own (1ms) value.
     */
    duration(name: LibMotionDuration, context?: Element): number {
        const raw = this.readToken(`--ui-motion-duration-${name}`, context);
        const parsed = parseCssTime(raw);
        if (parsed === null) {
            return this.enabled() ? FALLBACK_MS[name] : 1;
        }
        return parsed;
    }

    /** Resolve an easing token to its CSS value. */
    easing(name: LibMotionEasing, context?: Element): string {
        const raw = this.readToken(`--ui-motion-ease-${name}`, context);
        return raw || FALLBACK_EASE[name];
    }

    /**
     * `Element.animate()` with the tokens applied, and reduced motion handled
     * once here instead of in every caller.
     *
     * `duration` and `easing` accept a token name or a raw value, so an
     * exceptional case can still pass `600` without leaving the helper.
     * Returns `null` where the Web Animations API is unavailable (SSR).
     */
    animate(
        element: Element,
        keyframes: Keyframe[] | PropertyIndexedKeyframes,
        options: Omit<KeyframeAnimationOptions, 'duration' | 'easing'> & {
            duration?: LibMotionDuration | number;
            easing?: LibMotionEasing | string;
        } = {},
    ): Animation | null {
        if (typeof element.animate !== 'function') return null;

        const { duration = 'base', easing = 'standard', ...rest } = options;

        const ms =
            typeof duration === 'number'
                ? this.enabled()
                    ? duration
                    : 1
                : this.duration(duration, element);

        const ease =
            easing in FALLBACK_EASE
                ? this.easing(easing as LibMotionEasing, element)
                : (easing as string);

        return element.animate(keyframes, { ...rest, duration: ms, easing: ease });
    }

    private readToken(name: string, context?: Element): string {
        if (!this.view) return '';
        const target = context ?? this.document.documentElement;
        return this.view.getComputedStyle(target).getPropertyValue(name).trim();
    }
}

/** Parse a CSS `<time>` (`220ms`, `0.22s`) to milliseconds. */
function parseCssTime(value: string): number | null {
    if (!value) return null;
    const match = /^(-?[\d.]+)(ms|s)$/.exec(value);
    if (!match) return null;
    const amount = Number.parseFloat(match[1]);
    if (!Number.isFinite(amount)) return null;
    return match[2] === 's' ? amount * 1000 : amount;
}
