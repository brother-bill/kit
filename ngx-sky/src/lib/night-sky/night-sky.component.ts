import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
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

/**
 * The night sky the page scrolls over.
 *
 * Fixed to the viewport, behind everything, `aria-hidden`. Content moves; the
 * sky does not — which is the "full-screen background you can still scroll
 * past" the operator asked for, and is NOT scroll jacking: nothing here reads
 * `scrollY`, nothing is pinned, and the wheel is never captured. The only
 * clock is CSS.
 *
 * Deliberately no WebGL. This replaced a three.js coin pile that cost a
 * **527 kB lazy chunk** to render one boxed object inside a card; the whole
 * sky is inline SVG plus a stylesheet, and has far more presence for it.
 *
 * ~640 stars, of which 380 never animate. That split is deliberate on two
 * counts: every star twinkling is the tell that makes a starfield look cheap,
 * and a static plane costs nothing to run, so the density is close to free.
 *
 * Motion is gated on `LibMotionService.enabled()` rather than a hand-written
 * media query — ticket #57 collapsed 63 of those onto the service, and a new
 * one here would be a regression. With motion off the sky renders at its
 * resting state: stars present, nothing moving.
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
    },
})
export class NightSkyComponent {
    protected readonly motion = inject(LibMotionService);

    protected readonly skyW = SKY_W;
    protected readonly skyH = SKY_H;
    protected readonly dust = STARS_DUST;
    protected readonly mid = STARS_MID;
    protected readonly near = STARS_NEAR;
    protected readonly beacons = BEACONS;
    protected readonly comets = COMETS;
}
