import {
    DOCUMENT,
    DestroyRef,
    Injectable,
    InjectionToken,
    computed,
    effect,
    inject,
    makeEnvironmentProviders,
    provideEnvironmentInitializer,
    signal,
    untracked,
    type EnvironmentProviders,
    type Provider,
    type Signal,
    type Type,
    type WritableSignal,
} from '@angular/core';
import { SIGNAL } from '@angular/core/primitives/signals';
import {
    UI_SCALE_PREFERENCE_DEFAULT,
    clampUiScalePreference,
    fluidUiScale,
} from './ui-scale-curve';

/**
 * The custom property the service writes, and `tokens()` reads for its
 * `html { font-size }` rule (`styles/_tokens.scss`). The one knob for
 * high-DPI scaling (responsive.md).
 */
export const LIB_UI_SCALE_CSS_PROPERTY = '--lib-ui-scale';

/** Where the user's preference is persisted unless `storageKey` says otherwise. */
export const LIB_UI_SCALE_STORAGE_KEY = 'lib-ui-scale';

/** The fallback when the user's default font size cannot be measured (SSR). */
const FALLBACK_DEFAULT_FONT_PX = 16;

/**
 * The slice of the Web Storage API the service uses, so a spec or a story can
 * hand it something in memory instead of the real `localStorage`.
 */
export interface LibUiScaleStorage {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
}

/** Overrides the storage; unset, the service uses `window.localStorage`. */
export const LIB_UI_SCALE_STORAGE = new InjectionToken<LibUiScaleStorage>(
    'LIB_UI_SCALE_STORAGE',
);

/**
 * A {@link LibUiScaleStorage} that forgets on reload. For specs and stories,
 * where a preference set by one must not leak into the next, and nothing
 * should touch the real `localStorage`.
 */
@Injectable()
export class LibUiScaleMemoryStorage implements LibUiScaleStorage {
    private readonly items = new Map<string, string>();

    getItem(key: string): string | null {
        return this.items.get(key) ?? null;
    }

    setItem(key: string, value: string): void {
        this.items.set(key, value);
    }
}

export interface LibUiScaleOptions {
    /** The storage key for the preference. Default {@link LIB_UI_SCALE_STORAGE_KEY}. */
    storageKey?: string;
    /**
     * Where the preference lives: an instance, or a class the injector
     * constructs. Default: `window.localStorage`. Pass
     * {@link LibUiScaleMemoryStorage} in specs and stories.
     */
    storage?: LibUiScaleStorage | Type<LibUiScaleStorage>;
    /**
     * Write `--lib-ui-scale` to `<html>`'s inline style as the effective
     * scale changes. Default `true`. Stories pass `false`: the Storybook
     * `uiScale` toolbar global owns that property there, and two writers on
     * one inline property would fight.
     */
    applyToDocument?: boolean;
}

interface LibUiScaleConfig {
    storageKey: string;
    applyToDocument: boolean;
}

const LIB_UI_SCALE_CONFIG = new InjectionToken<LibUiScaleConfig>('LIB_UI_SCALE_CONFIG');

/**
 * The JS half of high-DPI scaling: one effective scale, as a signal, from
 * the viewport and the user's preference.
 *
 * ```
 * effective = clampUiScalePreference(preference) × fluidUiScale(viewportWidth)
 * ```
 *
 * `fluidUiScale` is tt-budget's `clamp(100%, 80% + 0.25vw, 118%)` lifted into
 * TypeScript and extended to 1.25 at 4K (`ui-scale-curve.ts`), so a 1440p or
 * 4K monitor reads comfortably while laptops are untouched; the preference
 * is the user's own multiplier on top, persisted across reloads.
 *
 * **CSS does not need this service.** Everything rem-sized already follows
 * `--lib-ui-scale`, which the service writes to `<html>` once
 * {@link provideUiScale} enables it. It exists for the settings control that
 * sets the preference, and for the code that has to *know* the scale in
 * pixels: a canvas, a virtual-scroll row height, a Web Animations keyframe.
 * Those read {@link rootFontPx}, which is valid with or without the provider.
 *
 * **Without {@link provideUiScale} the service is inert**: `effective` is 1,
 * nothing is written to the DOM or to storage, no listeners are attached,
 * and `rootFontPx` is the user's measured default. The same is true under
 * SSR (no `window`): the client picks up the real answer on hydration.
 *
 * Two things it deliberately does not do:
 * - **Multiply by `devicePixelRatio`.** CSS pixels already include OS display
 *   scaling: a 4K monitor at 200% reports 1920 CSS px and must not be
 *   enlarged a second time. The ratio is exposed for whoever needs it (a
 *   canvas backing store), never applied.
 * - **Fight browser zoom.** Zooming in shrinks the CSS width and so lowers
 *   the fluid default, exactly as it did tt-budget's `vw` clamp; zoom is the
 *   user's own multiplier and 200% must land at 200%.
 */
@Injectable({ providedIn: 'root' })
export class LibUiScaleService {
    private readonly document = inject(DOCUMENT);
    private readonly view = this.document.defaultView;
    private readonly config = inject(LIB_UI_SCALE_CONFIG, { optional: true });
    private readonly storage: LibUiScaleStorage | null;

    /**
     * `true` once {@link provideUiScale} is in the injector and there is a
     * window to measure. `false` is the inert state: `effective` stays 1.
     */
    readonly enabled: boolean;

    /**
     * The user's own multiplier, clamped to [0.875, 1.5] on every write and
     * persisted under the configured storage key. Reads back whatever was
     * stored last time; corrupt or missing storage reads as 1.
     */
    readonly preference: WritableSignal<number>;

    /** `window.innerWidth` in CSS px, updated on resize at most once a frame. */
    readonly viewportWidth: Signal<number>;

    /**
     * `window.devicePixelRatio`, live (it changes when a window moves between
     * monitors, or on zoom). Exposed, not multiplied in: see the class note.
     */
    readonly devicePixelRatio: Signal<number>;

    /** The viewport-driven default, before the preference. `fluidUiScale(viewportWidth)`. */
    readonly fluidDefault: Signal<number>;

    /**
     * `preference × fluidDefault`, rounded to four decimals so the signal and
     * the CSS value agree. Exactly 1 while the service is inert.
     */
    readonly effective: Signal<number>;

    /**
     * The user's default font size in CSS px (`font-size: medium`; 16 unless
     * they raised it in the browser or OS), measured once at construction.
     * The base `--lib-ui-scale` multiplies: `html { font-size: 100% × scale }`.
     */
    readonly defaultFontPx: number;

    /**
     * `defaultFontPx × effective`: what `1rem` resolves to on a page whose
     * root is the look-agnostic `100%` base. Safe to read without the
     * provider, where it is simply the user's default.
     *
     * A look that rebases `<html>` on its own token (material's body-medium,
     * 0.875rem; retro's `--font-size-base`) multiplies that factor in as
     * well; this figure is the base before a look's factor.
     */
    readonly rootFontPx: Signal<number>;

    constructor() {
        const destroyRef = inject(DestroyRef);
        const view = this.view;

        this.enabled = this.config !== null && view !== null;
        this.storage = this.enabled ? this.resolveStorage() : null;
        this.defaultFontPx = measureDefaultFontPx(this.document);

        const width = signal(view?.innerWidth ?? 0);
        const ratio = signal(view?.devicePixelRatio ?? 1);
        this.viewportWidth = width.asReadonly();
        this.devicePixelRatio = ratio.asReadonly();

        this.preference = clampedSignal(this.readPreference(), next => this.persist(next));

        this.fluidDefault = computed(() => fluidUiScale(this.viewportWidth()));
        this.effective = computed(() =>
            this.enabled ? roundScale(this.preference() * this.fluidDefault()) : 1,
        );
        this.rootFontPx = computed(() => this.defaultFontPx * this.effective());

        if (this.enabled && view) {
            this.trackViewportWidth(view, width, destroyRef);
            this.trackDevicePixelRatio(view, ratio, destroyRef);
        }

        effect(() => {
            if (!this.enabled || !this.config?.applyToDocument) return;
            this.document.documentElement.style.setProperty(
                LIB_UI_SCALE_CSS_PROPERTY,
                String(this.effective()),
            );
        });
    }

    /** One `innerWidth` read per frame, however many resize events arrive. */
    private trackViewportWidth(
        view: Window,
        width: WritableSignal<number>,
        destroyRef: DestroyRef,
    ): void {
        let frame: number | null = null;
        const measure = (): void => {
            frame = null;
            width.set(view.innerWidth);
        };
        const onResize = (): void => {
            if (frame !== null) return;
            if (typeof view.requestAnimationFrame !== 'function') {
                measure();
                return;
            }
            frame = view.requestAnimationFrame(measure);
        };
        view.addEventListener('resize', onResize);
        destroyRef.onDestroy(() => {
            view.removeEventListener('resize', onResize);
            if (frame !== null) view.cancelAnimationFrame(frame);
        });
    }

    /**
     * There is no `devicePixelRatio` change event; the idiom is a media query
     * for the *current* ratio, re-armed each time it stops matching.
     */
    private trackDevicePixelRatio(
        view: Window,
        ratio: WritableSignal<number>,
        destroyRef: DestroyRef,
    ): void {
        // Guarded on the function, not on `view`: jsdom and some SSR shims
        // provide a window object without matchMedia.
        if (typeof view.matchMedia !== 'function') return;

        let query: MediaQueryList | null = null;
        const onChange = (): void => {
            ratio.set(view.devicePixelRatio);
            arm();
        };
        const arm = (): void => {
            query?.removeEventListener('change', onChange);
            query = view.matchMedia(`(resolution: ${view.devicePixelRatio}dppx)`);
            query.addEventListener('change', onChange);
        };
        arm();
        destroyRef.onDestroy(() => query?.removeEventListener('change', onChange));
    }

    private resolveStorage(): LibUiScaleStorage | null {
        const provided = inject(LIB_UI_SCALE_STORAGE, { optional: true });
        if (provided) return provided;
        try {
            // Reading `localStorage` itself throws in a sandboxed iframe or
            // with cookies blocked; that is "no storage", not an error.
            return this.view?.localStorage ?? null;
        } catch {
            return null;
        }
    }

    private readPreference(): number {
        if (!this.storage || !this.config) return UI_SCALE_PREFERENCE_DEFAULT;
        try {
            const raw = this.storage.getItem(this.config.storageKey);
            if (raw === null) return UI_SCALE_PREFERENCE_DEFAULT;
            // parseFloat, not Number: `Number('')` is 0, which would clamp to
            // the floor instead of reading as "nothing stored".
            return clampUiScalePreference(Number.parseFloat(raw));
        } catch {
            return UI_SCALE_PREFERENCE_DEFAULT;
        }
    }

    private persist(value: number): void {
        if (!this.storage || !this.config) return;
        try {
            this.storage.setItem(this.config.storageKey, String(value));
        } catch {
            /* storage full or unavailable: the preference still applies this session */
        }
    }
}

/**
 * Enable high-DPI scaling: the service measures the viewport, applies the
 * user's persisted preference and writes `--lib-ui-scale` to `<html>`.
 *
 * ```ts
 * // app.config.ts
 * providers: [provideUiScale()]
 * ```
 *
 * Belongs in the application's providers, next to `provideLibUi()`: the
 * service is `providedIn: 'root'`, so a provider in a lazy route's injector
 * would not reach it.
 */
export function provideUiScale(options: LibUiScaleOptions = {}): EnvironmentProviders {
    const providers: Provider[] = [
        {
            provide: LIB_UI_SCALE_CONFIG,
            useValue: {
                storageKey: options.storageKey ?? LIB_UI_SCALE_STORAGE_KEY,
                applyToDocument: options.applyToDocument ?? true,
            } satisfies LibUiScaleConfig,
        },
    ];
    if (options.storage) {
        providers.push(
            typeof options.storage === 'function'
                ? { provide: LIB_UI_SCALE_STORAGE, useClass: options.storage }
                : { provide: LIB_UI_SCALE_STORAGE, useValue: options.storage },
        );
    }
    return makeEnvironmentProviders([
        ...providers,
        // Construct the service eagerly so its effect writes the property at
        // startup, before anything injects it.
        provideEnvironmentInitializer(() => {
            inject(LibUiScaleService);
        }),
    ]);
}

/**
 * A `WritableSignal` whose every write goes through the clamp, so a reader
 * never sees an out-of-range value, not even between a `set` and the next
 * effect. Shares the inner signal's reactive node, so `isSignal`, `effect`
 * and `computed` treat it as the signal it wraps.
 */
function clampedSignal(initial: number, onWrite: (value: number) => void): WritableSignal<number> {
    const inner = signal(clampUiScalePreference(initial));
    const write = (value: number): void => {
        const next = clampUiScalePreference(value);
        if (next === untracked(inner)) return;
        inner.set(next);
        onWrite(next);
    };
    const wrapped = (() => inner()) as WritableSignal<number>;
    wrapped[SIGNAL] = inner[SIGNAL];
    wrapped.set = write;
    wrapped.update = updater => write(updater(untracked(inner)));
    wrapped.asReadonly = () => inner.asReadonly();
    return wrapped;
}

/** Four decimals: enough for any product of the curve and a preference. */
function roundScale(value: number): number {
    return Math.round(value * 10_000) / 10_000;
}

/**
 * The user's default font size: what `font-size: medium` resolves to, which
 * is the browser or OS setting, not `<html>`'s current size (the look may
 * have rebased that, and the scale itself will). Needs a window and a body
 * to compute styles against; otherwise 16, the universal default.
 */
function measureDefaultFontPx(document: Document): number {
    const view = document.defaultView;
    const body = document.body as HTMLElement | null;
    if (!view || typeof view.getComputedStyle !== 'function' || !body) {
        return FALLBACK_DEFAULT_FONT_PX;
    }
    const probe = document.createElement('div');
    // `sans-serif`, not inherited: a `monospace` ancestor would make
    // `medium` resolve to the (smaller) monospace default.
    probe.style.cssText =
        'position:absolute;visibility:hidden;pointer-events:none;font-family:sans-serif;font-size:medium;';
    body.append(probe);
    try {
        const px = Number.parseFloat(view.getComputedStyle(probe).fontSize);
        return Number.isFinite(px) && px > 0 ? px : FALLBACK_DEFAULT_FONT_PX;
    } finally {
        probe.remove();
    }
}
