import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { LibProgressBarComponent, type ProgressBarMode } from './lib-progress-bar.component';

@Component({
    standalone: true,
    imports: [LibProgressBarComponent],
    template: `
        <lib-progress-bar
            [mode]="mode()"
            [value]="value()"
            [ariaLabel]="ariaLabel()"
            [ariaValueText]="ariaValueText()" />
    `,
})
class HostComponent {
    mode = signal<ProgressBarMode>('determinate');
    value = signal(0);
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
});
