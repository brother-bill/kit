import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    computed,
    ElementRef,
    Injector,
    afterNextRender,
    effect,
    inject,
    input,
    Renderer2,
    signal,
    untracked,
    viewChild,
} from '@angular/core';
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
 *   its own, server-rendered, and what a visitor gets when WebGL is missing,
 *   the context is lost, the chunk fails, or motion is off.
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
 */
@Component({
    selector: 'app-night-sky',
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
        if (this.skyUp && this.cityDone) this.fieldUp.set(true);
    }

    constructor() {
        // Browser only, inside afterNextRender so nothing runs during
        // prerender. TWO effects, because they have two lifetimes: the star
        // field boots once and outlives every route change (this component
        // is mounted by the app shell, not by a page), while the city is
        // created and destroyed as the route turns it on and off.
        afterNextRender(() => {
            const flag = new URLSearchParams(location.search).get('city') ?? '';
            const stats = flag.includes('stats');
            // No hover and a coarse pointer: a phone or tablet. The sky cannot
            // be dragged there, so half the frames buys the full resolution.
            const maxFps = isTouchOnly() ? 30 : 60;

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
                                // Always armed. Which gestures actually drag is
                                // decided per event from `pointerType` inside
                                // the renderer: mouse and pen do, touch never
                                // does.
                                interactive: true,
                                animate: untracked(() => this.motion.enabled()),
                                stats,
                                maxFps,
                                day: untracked(() => this.day()),
                                // The app shell, not a page: the sky outlives
                                // pages now, and content sections let the
                                // gesture bubble up to it.
                                surface: el.closest<HTMLElement>('.marketing-app') ?? document.body,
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
                                day: untracked(() => this.day()),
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
