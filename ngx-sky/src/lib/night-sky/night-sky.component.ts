import {
    ChangeDetectionStrategy,
    Component,
    ElementRef,
    Injector,
    afterNextRender,
    computed,
    effect,
    inject,
    input,
    signal,
    viewChild,
} from '@angular/core';
import { LibMotionService } from '@singularity/ngx-ui';
import {
    BEACONS,
    COMETS,
    SKY_H,
    SKY_W,
    STARS_DUST,
    STARS_MID,
    STARS_NEAR,
} from './night-sky.data';
import { CITY_LAYERS, CITY_WINDOWS } from './city.data';
import { DUSK_CITY_PLATE, NIGHT_CITY_PLATE, sceneFor } from './hero-plates';
import type { SkyHandle, SkyMood } from './night-sky-gl';

/**
 * Which moods get the catalogue engine rather than the procedural one.
 *
 * `aurora` is the live landing sky and the only one worth the 70 kB of real
 * stars. `void` and `ember` are comparison variants on their way out, and
 * `dusk` is daylight — there are no stars to draw.
 */
const CATALOGUE_MOODS: ReadonlySet<string> = new Set(['aurora']);

/**
 * The three skyline fills, precomputed: twilight ink #282132 mixed toward the
 * sky at the horizon (#ffd08e) by each layer's haze. Aerial perspective is the
 * depth cue here, exactly as dust extinction is in the night sky — and both
 * are properties a stack of flat silhouettes cannot have.
 */
const CITY_FILLS = ['#bf9b72', '#876e5a', '#4a3d41'] as const;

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
        '[class.night-sky--dusk]': 'dusk()',
    },
})
export class NightSkyComponent {
    /** Which atmosphere. One shader, three skies — see MOODS in night-sky-gl. */
    readonly mood = input<SkyMood>('aurora');

    /** The city program, not the star program — a different place, not a
     *  brighter one. */
    protected readonly dusk = computed(() => this.mood() === 'dusk');

    /**
     * Painted art for this mood, if any. A scene REPLACES the procedural sky
     * rather than layering over it — see the contract in hero-plates.ts — so
     * this also gates the shader below.
     */
    protected readonly scene = computed(() => sceneFor(this.mood()));

    /** The painted skyline for this hour, if one has been painted. */
    /**
     * The share of the viewport height the sky keeps, measured from the top.
     *
     * The plate is 2.04:1 and the hero is 1.6:1, so mounted whole and stood on
     * the viewport floor it is 706px tall in a 900px viewport and leaves 194px
     * of sky — most of which the blossom canopy occupies. Cropping its top
     * bought some of that back and not enough. The star field is 8,920
     * catalogue stars you can turn with a drag, and a letterbox is not
     * somewhere to put it.
     *
     * So the plate now HANGS from a fraction of the viewport height rather than
     * standing on its floor, and runs off the bottom of the screen.
     *
     * A fraction rather than a pixel offset, because the plate's height is
     * driven by the page's width: dropping it by a fixed 306px gives the sky
     * 52% of the screen at 1440 wide and 29% at 1920, since the plate grows
     * taller as the page grows wider. Stated as a share, the sky gets the same
     * half of the screen at every size.
     *
     * WHAT IT COSTS is the terrace and the pines, which fall below the fold.
     * That is a real loss, and it buys two things besides the sky. The bottom
     * of the frame was the busiest, most detailed part of the picture and it
     * sat directly under the hero copy. And the pines were a second foreground
     * canopy competing with `<app-blossom />` for the same job — the boughs
     * frame the hero now, which is what they were built for.
     *
     * Nothing is clipped at the bottom edge. The plate simply continues past
     * the viewport and the next content band scrolls over it, so there is no
     * cut to see. If the terrace has to come back, the fix is not a smaller
     * share here — it is making the hero taller than the viewport so the rest
     * of the picture is reachable by scrolling, which means the plate stops
     * being a fixed backdrop. That is a real change, not a number.
     */
    protected readonly skyShare = 0.52;

    protected readonly cityPlate = computed(() => {
        if (this.scene()) return null;
        if (this.mood() === 'aurora') return NIGHT_CITY_PLATE;
        if (this.mood() === 'dusk') return DUSK_CITY_PLATE;
        return null;
    });

    protected readonly motion = inject(LibMotionService);
    private readonly injector = inject(Injector);

    private readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('field');

    /** True once the shader is actually drawing; cross-fades the SVG base out. */
    protected readonly fieldUp = signal(false);

    protected readonly skyW = SKY_W;
    protected readonly skyH = SKY_H;
    protected readonly dust = STARS_DUST;
    protected readonly mid = STARS_MID;
    protected readonly near = STARS_NEAR;
    protected readonly beacons = BEACONS;
    protected readonly comets = COMETS;

    protected readonly cityLayers = CITY_LAYERS;
    protected readonly cityWindows = CITY_WINDOWS;
    protected readonly cityFills = CITY_FILLS;

    constructor() {
        // Browser only. The effect lives INSIDE afterNextRender so it never
        // runs during prerender, and re-runs whenever the mood changes —
        // which is what a theme toggle is: aurora and dusk are two different
        // GLSL programs, so switching them means tearing the context down and
        // building a new one, not writing a uniform.
        afterNextRender(() => {
            effect(
                onCleanup => {
                    const mood = this.mood();
                    // Painted plates are an alternative to the field, not a
                    // backdrop for it: with a scene mounted the canvas is not
                    // in the DOM and the shader would be paying for a frame
                    // nobody sees.
                    if (this.scene()) return;

                    // The catalogue sky still runs under reduced motion. It is
                    // a thing you look at and turn, not a thing that moves at
                    // you: with `animate` off it simply holds still, which is
                    // a better answer than replacing a real sky with a static
                    // drawing of a fake one. Every other renderer here is pure
                    // ambient motion and stays gated.
                    if (!this.motion.enabled() && !CATALOGUE_MOODS.has(mood)) return;

                    const el = this.canvasRef()?.nativeElement;
                    if (!el) return;

                    let handle: SkyHandle | null = null;
                    let cancelled = false;

                    // three.js entered this app through exactly one import and
                    // left a 527 kB chunk behind it. Both renderers below are a
                    // few kB of our own source and stay out of the initial
                    // bundle for the same reason.
                    const boot = CATALOGUE_MOODS.has(mood)
                        ? import('./star-field').then(({ startStarField }) =>
                              startStarField(el, {
                                  // Drag-to-look on a coarse pointer would have
                                  // to take vertical drag away from the page
                                  // scroll, which is the scroll-jacking this
                                  // page removed on purpose. Touch gets the
                                  // drift instead.
                                  interactive: matchMedia('(pointer: fine)').matches,
                                  animate: this.motion.enabled(),
                                  plate: !!this.cityPlate(),
                                  // The page element, not the canvas: content
                                  // bands cover the backdrop, so a listener on
                                  // the canvas never sees the gesture.
                                  surface: el.closest<HTMLElement>('.page'),
                              }),
                          )
                        : import('./night-sky-gl').then(({ startSky }) =>
                              startSky(el, mood, !!this.cityPlate()),
                          );

                    void boot
                        .then(h => {
                            // A fast toggle can resolve this import after the
                            // effect has already been torn down; without the
                            // guard that leaks a live rAF loop per flip.
                            if (cancelled) {
                                h?.destroy();
                                return;
                            }
                            handle = h;
                            if (handle) this.fieldUp.set(true);
                        })
                        .catch(() => {
                            /* The SVG base layer is already the page. */
                        });

                    onCleanup(() => {
                        cancelled = true;
                        handle?.destroy();
                        this.fieldUp.set(false);
                    });
                },
                { injector: this.injector },
            );
        });
    }
}
