import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { NightSkyComponent } from './night-sky.component';

/**
 * WEBGL ABSENT — which is the interesting case, and the one jsdom gives us for
 * free: `canvas.getContext('webgl2')` returns null there, so `startStarField`
 * resolves to null and the component has to fall back rather than throw.
 *
 * That is the same path a real visitor takes on a machine with no WebGL2, a
 * lost context, or a chunk that failed to load, and it is the reason the SVG
 * field is real content rather than a placeholder. The assertions below are
 * about the SERVER-RENDERABLE layer: the stars, the loader and the
 * `aria-hidden` that keeps all of it out of the accessibility tree.
 *
 * The city is off on purpose. It would pull three.js in through a dynamic
 * import for no extra coverage — the fallback under test is the star field's.
 */
describe('NightSkyComponent (no WebGL)', () => {
    let fixture: ComponentFixture<NightSkyComponent>;

    /** Let the boot's dynamic import and its `.then` chain settle. */
    const settle = async (): Promise<void> => {
        await fixture.whenStable();
        await new Promise(resolve => setTimeout(resolve, 0));
        await fixture.whenStable();
    };

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [NightSkyComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(NightSkyComponent);
        fixture.componentRef.setInput('city', false);
        fixture.detectChanges();
        await settle();
    });

    it('creates', () => {
        expect(fixture.componentInstance).toBeTruthy();
    });

    it('is hidden from assistive technology — it is decoration, not content', () => {
        expect(fixture.nativeElement.getAttribute('aria-hidden')).toBe('true');
    });

    it('renders the SVG star field, so the sky is a picture without WebGL', () => {
        const svg = fixture.nativeElement.querySelector('svg.sky__svg');
        expect(svg).toBeTruthy();
        // ~640 stars across dust/mid/near plus the beacons. The exact count is
        // the data's business; that there are hundreds is this layer's.
        expect(svg.querySelectorAll('circle').length).toBeGreaterThan(100);
    });

    it('marks itself fallback once the renderer reports itself unavailable', () => {
        const host = fixture.nativeElement as HTMLElement;
        expect(host.classList.contains('night-sky--fallback')).toBe(true);
        // And NOT the state that hides the SVG behind a live canvas.
        expect(host.classList.contains('night-sky--field')).toBe(false);
    });

    it('leaves no canvas behind when the boot fails', () => {
        // The boot creates one and the failure path must not reveal it; the
        // stylesheet would otherwise paint an empty 300x150 box over the SVG.
        expect(fixture.nativeElement.querySelector('canvas.sky__city')).toBeNull();
    });

    it('keeps the loader in the DOM for the stylesheet to fade out', () => {
        expect(fixture.nativeElement.querySelector('.sky__loader')).toBeTruthy();
    });

    it('shows no constellation tooltip until something is hovered', () => {
        expect(fixture.nativeElement.querySelector('.sky__tip')).toBeNull();
    });
});
