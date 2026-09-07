import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    ElementRef,
    afterNextRender,
    inject,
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
import type { SkyHandle } from './night-sky-gl';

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
    },
})
export class NightSkyComponent {
    protected readonly motion = inject(LibMotionService);
    private readonly destroyRef = inject(DestroyRef);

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

    constructor() {
        afterNextRender(() => {
            if (!this.motion.enabled()) return;

            const el = this.canvasRef()?.nativeElement;
            if (!el) return;

            let handle: SkyHandle | null = null;

            // three.js entered this app through exactly one import and left a
            // 527 kB chunk behind it. This is the only entry point for the
            // renderer, it is a few kB of our own source, and it stays out of
            // the initial bundle for the same reason.
            void import('./night-sky-gl')
                .then(({ startSky }) => {
                    handle = startSky(el);
                    if (handle) this.fieldUp.set(true);
                })
                .catch(() => {
                    /* The SVG base layer is already the page; nothing to recover. */
                });

            this.destroyRef.onDestroy(() => handle?.destroy());
        });
    }
}
