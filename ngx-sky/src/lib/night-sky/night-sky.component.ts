import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    computed,
    Injector,
    afterNextRender,
    effect,
    inject,
    input,
    output,
    Renderer2,
    signal,
    untracked,
    viewChild,
} from '@angular/core';
import type { ElementRef } from '@angular/core';
import { LibMotionService } from '@singularity/ngx-ui';
import { ThemeMode, ThemeService } from '@singularity/ngx-utils';
import {
    BEACONS,
    COMETS,
    SKY_H,
    SKY_W,
    STARS_DUST,
    STARS_MID,
    STARS_NEAR,
} from './night-sky.data';
import type { CityHandle } from './city-3d';
import type { SkyHover, StarFieldHandle } from './star-field';
import { CONSTELLATIONS, type ConstellationInfo } from './constellation-names';

/** What the constellation tooltip shows, and where. */
export interface SkyTip extends SkyHover, ConstellationInfo {
    left: number;
    top: number;
}
import { isTouchOnly } from './render-budget';

/**
 * The night sky the page scrolls over.
 *
 * Fixed to the viewport, behind everything, `aria-hidden`. Content moves; the
 * sky does not — the "full-screen background you can still scroll past". This
 * is NOT scroll jacking: nothing reads `scrollY`, nothing is pinned, and the
 * wheel is never captured.
 *
 * TWO LAYERS, and the lower one is real content rather than a placeholder:
 *
 *   BASE — an inline-SVG field of ~640 stars over a nebula wash. Complete on
 *   its own, server-rendered, and what a visitor gets when WebGL is missing
 *   or only software-rendered (no usable GPU; see `startStarField`), the
 *   context is lost, or the chunk fails.
 *
 *   FIELD — a fragment shader on a full-screen quad, dynamically imported so
 *   it never reaches the initial bundle. Domain-warped fBm gas, stars with a
 *   real point-spread, and dust that EXTINCTS the field behind it.
 *
 * That last property is the whole reason this layer exists. Occlusion — dust
 * passing in front of stars and swallowing them — is the depth cue that discs
 * over a gradient can never produce, and its absence is what made the
 * SVG-only sky read as gimmicky however many stars went into it. More stars
 * could not have fixed it; it was a property of the renderer.
 *
 * Motion is gated on `LibMotionService.enabled()`, not a hand-written media
 * query — ticket #57 collapsed 63 of those onto the service, and the service
 * also carries the app-level motion switch that a media query would miss.
 *
 * MOUNTING IT. Once, in the app shell above the router outlet — not inside a
 * page. A route change would otherwise destroy it, refetch the star catalogue,
 * rebuild the renderer and replay the loader; here the route only decides
 * whether the city is on. Everything a consumer has to supply — where the
 * data is served from, what may be dragged, what may not — is an input, and
 * the defaults are the ones ttbudget.com uses. See the package README,
 * especially the asset glob and the attribution requirement that comes with
 * the data.
 */
@Component({
    selector: 'ngx-sky',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    templateUrl: './night-sky.component.html',
    styleUrl: './night-sky.component.scss',
    host: {
        'aria-hidden': 'true',
        '[class.night-sky--still]': '!motion.enabled()',
        '[class.night-sky--field]': 'fieldUp()',
        '[class.night-sky--fallback]': 'fallback()',
    },
})
export class NightSkyComponent {
    /** The 3D city over the stars. Off on the pages that are for reading. */
    readonly city = input(true);

    /**
     * Where `stars.bin`, `constellations.bin`, `city.bin` and
     * `city-ground.bin` are served from.
     *
     * The data ships with this package under `assets/sky/`; a consumer copies
     * it into its own output with an `angular.json` assets glob and tells the
     * component where it landed. `/sky` is what that glob produces by default,
     * so most apps never set this — see the README.
     */
    readonly assetBase = input('/sky');

    /**
     * What the drag listener is attached to — NOT the canvas.
     *
     * The canvas is the backdrop and every content band sits above it, so a
     * pointerdown lands on a `<section>` and never reaches us. The listener
     * has to sit on a common ancestor of both. `document.body` always is one,
     * which is why it is the default.
     *
     * A string is resolved as a selector: `closest()` from inside this
     * component first (an ancestor), then `document.querySelector` (anything
     * else on the page), then `document.body`. Passing an element skips all
     * of that.
     */
    readonly surface = input<HTMLElement | string | null>(null);

    /**
     * The region a drag may START in, as a selector matched with `closest`.
     *
     * The surface above is deliberately huge; this says where turning the sky
     * is the gesture someone meant. A drag that starts over body copy is
     * someone selecting a sentence.
     */
    readonly dragSelector = input('[data-sky-drag]');

    /**
     * Extra selectors that never start a drag, on top of the built-in list of
     * things with their own click behaviour (links, buttons, form controls,
     * `[role="button"]`).
     *
     * This is where an app names its own chrome — `app-site-header`,
     * `app-site-footer`. Those names belong to the consumer, so the library
     * takes them as an input rather than knowing them.
     */
    readonly nonDraggable = input<readonly string[]>([]);

    /**
     * Whether dragging exists at all. Which GESTURES drag is still decided per
     * event inside the renderer: mouse and pen do, touch never does.
     */
    readonly interactive = input(true);

    /**
     * Frame cap. Unset means 60, or 30 on a device that cannot drag — where
     * nothing but the twinkle moves, and the saved frames pay for drawing at
     * the screen's own resolution instead of two-thirds of it.
     */
    readonly maxFps = input<number | undefined>(undefined);

    /** Device pixels per frame either canvas may fill — see render-budget.ts. */
    readonly pixelBudget = input<number | undefined>(undefined);

    /** Expose GPU/CPU frame time on `window.__skyStats`. Measurement only. */
    readonly stats = input(false);

    /**
     * Both canvases are up and the loader has gone. Fires once per boot; a
     * teardown (theme crossfade, destroy) and re-boot fires it again.
     */
    readonly ready = output<void>();

    /**
     * The constellation under the pointer, or null when it leaves one. The
     * component already draws its own tooltip from this; the output is for
     * consumers that want to do something else with it too.
     */
    readonly hover = output<SkyHover | null>();

    protected readonly motion = inject(LibMotionService);
    private readonly theme = inject(ThemeService);
    /** Daylight: the light theme. Both canvases crossfade to it. */
    private readonly day = computed(() => this.theme.resolvedMode() === ThemeMode.LIGHT);
    private readonly injector = inject(Injector);
    private readonly renderer = inject(Renderer2);
    private readonly destroyRef = inject(DestroyRef);

    /**
     * Where the shader's canvas gets mounted — NOT the canvas itself.
     *
     * The canvas is created inside the boot effect and removed when that effect
     * tears down, and it has to work that way for two reasons.
     *
     * FIRST, because of how a WebGL context dies. `destroy()` calls `loseContext()` to hand the GPU memory back
     * promptly, which is correct; what is NOT correct is reusing the element
     * afterwards, because `getContext('webgl2')` on the same canvas returns the
     * SAME, now-lost context. Every shader then fails to compile with a null
     * info log, the program link returns null, and the renderer reports itself
     * unavailable.
     *
     * That is what a theme toggle did. Dark booted the star field; switching to
     * light tore it down and lost the context; switching back got the dead
     * context, failed to link, and fell through to the 640-star SVG base —
     * which looks like "the stars stopped working" and is impossible to tell
     * from a missing asset, because nothing throws.
     *
     * A canvas that belongs to exactly one boot cannot inherit a lost context.
     *
     * SECOND, because a canvas in the template is a `viewChild` signal, and a
     * mood change invalidates the mood AND the element in two separate passes —
     * so the effect ran twice per toggle, the first run booting a whole
     * renderer against the canvas that was already being replaced. It linked
     * against the dying context, failed, and logged a shader error with a null
     * info log. Owning the element here means one boot per mood, full stop.
     *
     * `Renderer2` rather than `document.createElement`, because the component's
     * renderer applies the emulated-encapsulation attribute. Without it the
     * stylesheet's `.sky__field` rule does not match an element this file
     * created, and the canvas lays out at its default 300x150.
     */
    private readonly fieldHost = viewChild<ElementRef<HTMLElement>>('fieldHost');

    /**
     * True once BOTH canvases have something to show. The star field boots in
     * half a second and the city takes a few; revealing them as they came
     * meant three different skies in three seconds — the server-rendered SVG
     * stars, then the catalogue sky fading over them, then the city. Now the
     * loader holds until the star field is up and the city has drawn its
     * first frame, and the two fade in together. A slow network gets the sky
     * alone after a timeout rather than a loader forever.
     */
    protected readonly fieldUp = signal(false);

    /** WebGL is unavailable or failed: the loader goes and the SVG base stays. */
    protected readonly fallback = signal(false);

    /**
     * The constellation under the pointer, for the tooltip. Positioned from
     * the pointer with a small offset, and kept inside the viewport.
     */
    protected readonly tip = signal<SkyTip | null>(null);
    private readonly tipEl = viewChild<ElementRef<HTMLElement>>('tip');

    private onSkyHover(h: SkyHover | null): void {
        this.hover.emit(h);
        if (!h) {
            this.tip.set(null);
            return;
        }
        const info = CONSTELLATIONS[h.abbr] ?? { name: h.abbr, meaning: '' };
        const W = 240;
        const left = h.x + 18 + W > window.innerWidth ? h.x - 18 - W : h.x + 18;
        const top = Math.min(h.y + 18, window.innerHeight - 96);
        this.tip.set({ ...h, ...info, left, top });
    }

    protected readonly skyW = SKY_W;
    protected readonly skyH = SKY_H;
    protected readonly dust = STARS_DUST;
    protected readonly mid = STARS_MID;
    protected readonly near = STARS_NEAR;
    protected readonly beacons = BEACONS;
    protected readonly comets = COMETS;

    /**
     * Live handles. Both live as long as the site. The city is built once,
     * the first time a route wants it, and PARKED rather than destroyed when
     * a route does not: paused, its canvas hidden, everything still on the
     * GPU. Coming back to the landing page then costs one frame instead of
     * a decode, an upload and a fade — the whole point of keeping it.
     */
    private sky: StarFieldHandle | null = null;
    private cityHandle: CityHandle | null = null;
    private cityEl: HTMLCanvasElement | null = null;
    private skyUp = false;
    private cityDone = false;

    /** The first reveal waits for the sky and, if the first route has one, the city. */
    private reveal(): void {
        if (!this.skyUp || !this.cityDone) return;
        // `reveal()` is called from several places and most calls are no-ops;
        // only the transition is worth telling a consumer about.
        if (untracked(this.fieldUp)) return;
        this.fieldUp.set(true);
        this.ready.emit();
    }

    /**
     * The drag listener's host. See the `surface` input for why a string is
     * resolved against an ancestor first.
     */
    private resolveSurface(from: Element): HTMLElement {
        const s = this.surface();
        if (s instanceof HTMLElement) return s;
        if (typeof s === 'string' && s) {
            const found = from.closest<HTMLElement>(s) ?? document.querySelector<HTMLElement>(s);
            if (found) return found;
        }
        return document.body;
    }

    constructor() {
        // Browser only, inside afterNextRender so nothing runs during
        // prerender. TWO effects, because they have two lifetimes: the star
        // field boots once and outlives every route change (this component
        // is mounted by the app shell, not by a page), while the city is
        // created and destroyed as the route turns it on and off.
        afterNextRender(() => {
            const flag = new URLSearchParams(location.search).get('city') ?? '';
            // `?city=stats` turns the frame counter on without a rebuild; the
            // input turns it on for a consumer that always wants it.
            const stats = flag.includes('stats') || untracked(this.stats);
            // No hover and a coarse pointer: a phone or tablet. The sky cannot
            // be dragged there, so half the frames buys the full resolution.
            const maxFps = untracked(this.maxFps) ?? (isTouchOnly() ? 30 : 60);
            const pixelBudget = untracked(this.pixelBudget);
            // Read once, not tracked: these configure a boot, and re-reading
            // them reactively would tear a live renderer down and rebuild it
            // — which is exactly what the `fieldHost` note below warns about.
            const base = untracked(this.assetBase);
            const interactive = untracked(this.interactive);
            const dragSelector = untracked(this.dragSelector);
            const nonDraggable = untracked(this.nonDraggable);

            // ---- the sky, once ----
            effect(
                onCleanup => {
                    const host = this.fieldHost()?.nativeElement;
                    if (!host) return;

                    const el: HTMLCanvasElement = this.renderer.createElement('canvas');
                    this.renderer.addClass(el, 'sky__field');
                    this.renderer.appendChild(host, el);
                    let cancelled = false;

                    // The city gets seven seconds on the first load. Past that
                    // the sky shows alone and the city joins whenever it lands.
                    const cityTimeout = setTimeout(() => {
                        this.cityDone = true;
                        this.reveal();
                    }, 7000);

                    void import('./star-field')
                        .then(({ startStarField }) =>
                            startStarField(el, {
                                // Armed by default. Which gestures actually
                                // drag is decided per event from `pointerType`
                                // inside the renderer: mouse and pen do, touch
                                // never does.
                                interactive,
                                animate: untracked(() => this.motion.enabled()),
                                stats,
                                maxFps,
                                pixelBudget,
                                day: untracked(() => this.day()),
                                base,
                                // An ancestor of the canvas AND of the content
                                // bands above it: the sky outlives pages, and
                                // content sections let the gesture bubble up.
                                surface: untracked(() => this.resolveSurface(el)),
                                dragSelector,
                                nonDraggable,
                                drawGround: false,
                                onFrame: (yaw, pitch) => this.cityHandle?.setView(yaw, pitch),
                                onHover: h => this.onSkyHover(h),
                            }),
                        )
                        .then(h => {
                            if (cancelled) {
                                h?.destroy();
                                return;
                            }
                            this.sky = h;
                            if (h) {
                                this.skyUp = true;
                                this.reveal();
                            } else {
                                this.fallback.set(true);
                            }
                        })
                        .catch(() => {
                            /* The SVG base layer is already the page. */
                            this.fallback.set(true);
                        });

                    onCleanup(() => {
                        cancelled = true;
                        clearTimeout(cityTimeout);
                        this.sky?.destroy();
                        this.sky = null;
                        el.remove();
                        this.fieldUp.set(false);
                        this.fallback.set(false);
                    });
                },
                { injector: this.injector },
            );

            // ---- the city, with the route ----
            let booting = false;
            effect(
                () => {
                    const on = this.city() && !flag.includes('off');
                    const host = this.fieldHost()?.nativeElement;
                    if (!host) return;

                    if (!on) {
                        // Nothing to wait for on this route. Park the city if
                        // there is one: hidden and not drawing, but kept.
                        this.cityDone = true;
                        this.reveal();
                        if (this.cityEl) {
                            this.cityHandle?.pause();
                            this.renderer.addClass(this.cityEl, 'sky__city--parked');
                        }
                        return;
                    }

                    if (this.cityEl) {
                        // Back on the landing page. The canvas still holds
                        // its last frame; unhide it and let the loop run.
                        this.renderer.removeClass(this.cityEl, 'sky__city--parked');
                        this.cityHandle?.resume();
                        return;
                    }
                    if (booting) return;
                    booting = true;

                    const cityEl: HTMLCanvasElement = this.renderer.createElement('canvas');
                    this.renderer.addClass(cityEl, 'sky__city');
                    // A city that arrives after the reveal (first route had
                    // none) fades itself in; the first one rides the
                    // loader's reveal like everything else.
                    if (this.fieldUp()) cityEl.style.opacity = '0';
                    this.renderer.appendChild(host, cityEl);
                    this.cityEl = cityEl;

                    void import('./city-3d')
                        .then(({ startCity }) =>
                            startCity(cityEl, {
                                animate: untracked(() => this.motion.enabled()),
                                maxFps,
                                pixelBudget,
                                day: untracked(() => this.day()),
                                base,
                            }),
                        )
                        .then(c => {
                            this.cityHandle = c;
                            // The route may have moved on while the city
                            // was decoding: honour where it is now.
                            if (c && cityEl.classList.contains('sky__city--parked')) c.pause();
                            return c?.ready.then(() => {
                                cityEl.style.opacity = '';
                            });
                        })
                        .catch(() => {
                            /* The sky is a complete picture without it. */
                        })
                        .finally(() => {
                            this.cityDone = true;
                            this.reveal();
                        });
                },
                { injector: this.injector },
            );

            // Theme changes reach the canvases as a crossfade.
            effect(
                () => {
                    const day = this.day();
                    this.sky?.setDay(day);
                    this.cityHandle?.setDay(day);
                },
                { injector: this.injector },
            );

            // The motion preference, live — not just at boot. `motion.enabled()`
            // already tracks the OS media query; this is what lets a site-wide
            // toggle reach a renderer that is already running instead of only
            // the next one that boots.
            effect(
                () => {
                    const animate = this.motion.enabled();
                    this.sky?.setAnimate(animate);
                    this.cityHandle?.setAnimate(animate);
                },
                { injector: this.injector },
            );

            // The tooltip lives in the browser's top layer (`popover`), because
            // this host is a fixed, z-index 0 stacking context under every
            // content band and nothing inside it could otherwise show above
            // the hero copy. `@if` creates the element; this shows it.
            effect(
                () => {
                    const el = this.tipEl()?.nativeElement;
                    if (el && !el.matches(':popover-open')) el.showPopover();
                },
                { injector: this.injector },
            );

            // The city dies with the component, not with a route.
            this.destroyRef.onDestroy(() => {
                this.cityHandle?.destroy();
                this.cityHandle = null;
                this.cityEl?.remove();
                this.cityEl = null;
            });
        });
    }
}
