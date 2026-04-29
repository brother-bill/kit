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
    it('forwards aria-label to <mat-progress-bar>', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.ariaLabel.set('Loading transactions');
        fixture.detectChanges();

        const bar = fixture.nativeElement.querySelector('mat-progress-bar') as HTMLElement;
        expect(bar.getAttribute('aria-label')).toBe('Loading transactions');
    });

    it('omits aria-label when input is empty (no empty-string attribute)', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const bar = fixture.nativeElement.querySelector('mat-progress-bar') as HTMLElement;
        expect(bar.hasAttribute('aria-label')).toBe(false);
    });

    it('forwards aria-valuetext for descriptive announcements', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.ariaValueText.set('42 of 100 records imported');
        fixture.detectChanges();

        const bar = fixture.nativeElement.querySelector('mat-progress-bar') as HTMLElement;
        expect(bar.getAttribute('aria-valuetext')).toBe('42 of 100 records imported');
    });

    it('reflects the mode on <mat-progress-bar>', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.mode.set('indeterminate');
        fixture.detectChanges();
        const bar = fixture.nativeElement.querySelector('mat-progress-bar') as HTMLElement;
        expect(bar.getAttribute('mode')).toBe('indeterminate');
    });
});
