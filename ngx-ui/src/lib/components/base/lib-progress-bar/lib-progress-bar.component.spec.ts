import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { describe, it, expect, afterEach } from 'vitest';
import { LibMotionService } from '../../../services/motion/lib-motion.service';
import { reducedMotion } from '../../../services/motion/reduced-motion';
import {
    LibProgressBarComponent,
    type ProgressBarMode,
    type ProgressBarOrientation,
} from './lib-progress-bar.component';

@Component({
    standalone: true,
    imports: [LibProgressBarComponent],
    template: `
        <lib-progress-bar
            [mode]="mode()"
            [value]="value()"
            [orientation]="orientation()"
            [ariaLabel]="ariaLabel()"
            [ariaValueText]="ariaValueText()" />
    `,
})
class HostComponent {
    mode = signal<ProgressBarMode>('determinate');
    value = signal(0);
    orientation = signal<ProgressBarOrientation>('horizontal');
    ariaLabel = signal('');
    ariaValueText = signal('');
}

describe('LibProgressBarComponent', () => {
    const bar = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        return { fixture, el: () => fixture.nativeElement.querySelector('lib-progress-bar') as HTMLElement };
    };

    it('exposes the progressbar role with min/max bounds', () => {
        const { fixture, el } = bar();
        fixture.detectChanges();
        expect(el().getAttribute('role')).toBe('progressbar');
        expect(el().getAttribute('aria-valuemin')).toBe('0');
        expect(el().getAttribute('aria-valuemax')).toBe('100');
    });

    it('forwards aria-label to the host', () => {
        const { fixture, el } = bar();
        fixture.componentInstance.ariaLabel.set('Loading transactions');
        fixture.detectChanges();
        expect(el().getAttribute('aria-label')).toBe('Loading transactions');
    });

    it('omits aria-label when input is empty (no empty-string attribute)', () => {
        const { fixture, el } = bar();
        fixture.detectChanges();
        expect(el().hasAttribute('aria-label')).toBe(false);
    });

    it('forwards aria-valuetext for descriptive announcements', () => {
        const { fixture, el } = bar();
        fixture.componentInstance.ariaValueText.set('42 of 100 records imported');
        fixture.detectChanges();
        expect(el().getAttribute('aria-valuetext')).toBe('42 of 100 records imported');
    });

    it('reports aria-valuenow for determinate mode and drops it when indeterminate', () => {
        const { fixture, el } = bar();
        fixture.componentInstance.mode.set('determinate');
        fixture.componentInstance.value.set(42);
        fixture.detectChanges();
        expect(el().getAttribute('aria-valuenow')).toBe('42');

        fixture.componentInstance.mode.set('indeterminate');
        fixture.detectChanges();
        expect(el().hasAttribute('aria-valuenow')).toBe(false);
    });

    it('reflects the mode via a modifier class on the host', () => {
        const { fixture, el } = bar();
        fixture.componentInstance.mode.set('indeterminate');
        fixture.detectChanges();
        expect(el().classList.contains('lib-progress-bar--indeterminate')).toBe(true);
        expect(el().classList.contains('lib-progress-bar--determinate')).toBe(false);
    });

    it('fills along the width by default', () => {
        const { fixture, el } = bar();
        fixture.componentInstance.value.set(45);
        fixture.detectChanges();
        const fill = el().querySelector<HTMLElement>('.lib-progress-bar__fill')!;
        expect(el().classList.contains('lib-progress-bar--vertical')).toBe(false);
        expect(fill.style.width).toBe('45%');
        expect(fill.style.height).toBe('');
    });

    it('fills along the height when vertical, keeping the same ARIA value', () => {
        const { fixture, el } = bar();
        fixture.componentInstance.orientation.set('vertical');
        fixture.componentInstance.value.set(45);
        fixture.detectChanges();
        const fill = el().querySelector<HTMLElement>('.lib-progress-bar__fill')!;
        expect(el().classList.contains('lib-progress-bar--vertical')).toBe(true);
        expect(fill.style.height).toBe('45%');
        expect(fill.style.width).toBe('');
        expect(el().getAttribute('aria-valuenow')).toBe('45');
    });

    it('keeps a static class on the host beside its modifier classes', () => {
        @Component({
            standalone: true,
            imports: [LibProgressBarComponent],
            template: `<lib-progress-bar class="gauge" orientation="vertical" mode="determinate" />`,
        })
        class StaticClassHost {}
        TestBed.configureTestingModule({ imports: [StaticClassHost] });
        const fixture = TestBed.createComponent(StaticClassHost);
        fixture.detectChanges();
        const el = fixture.nativeElement.querySelector('lib-progress-bar') as HTMLElement;
        expect(el.classList.contains('gauge')).toBe(true);
        expect(el.classList.contains('lib-progress-bar--vertical')).toBe(true);
    });

    // Audit LIB-27: the still rendering used to sit behind a
    // prefers-reduced-motion query, which the app's motion switch never reached.
    describe('reduced motion', () => {
        afterEach(() => reducedMotion.setOverride(undefined));

        it('sweeps while motion is on', () => {
            const { fixture, el } = bar();
            fixture.componentInstance.mode.set('indeterminate');
            fixture.detectChanges();
            expect(el().classList).not.toContain('lib-progress-bar--still');
        });

        it("goes still, live, when the app's motion switch turns motion off", () => {
            const { fixture, el } = bar();
            fixture.componentInstance.mode.set('indeterminate');
            fixture.detectChanges();

            const motion = TestBed.inject(LibMotionService);
            motion.disabled.set(true);
            fixture.detectChanges();
            expect(el().classList).toContain('lib-progress-bar--still');

            motion.disabled.set(false);
            fixture.detectChanges();
            expect(el().classList).not.toContain('lib-progress-bar--still');
        });

        it('goes still under a reduced-motion override set outside Angular', () => {
            reducedMotion.setOverride(true);
            const { fixture, el } = bar();
            fixture.componentInstance.mode.set('query');
            fixture.detectChanges();
            expect(el().classList).toContain('lib-progress-bar--still');
        });
    });
});
