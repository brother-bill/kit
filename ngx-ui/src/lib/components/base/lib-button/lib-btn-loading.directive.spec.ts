import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { describe, it, expect } from 'vitest';
import { LibBtnDirective } from './lib-btn.directive';

@Component({
    standalone: true,
    imports: [LibBtnDirective, MatButtonModule, MatProgressSpinnerModule],
    template: `<button mat-button libBtn [loading]="loading()" [loadingLabel]="label()">
        Submit
    </button>`,
})
class HostComponent {
    loading = signal(false);
    label = signal('');
}

describe('LibBtnLoadingDirective (via libBtn host)', () => {
    it('does not show the spinner or set aria-busy by default', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();

        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
        expect(button.hasAttribute('aria-busy')).toBe(false);
        expect(button.querySelector('mat-progress-spinner')).toBeNull();
        expect(button.disabled).toBe(false);
    });

    it('sets aria-busy="true" and renders the spinner when loading flips on', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.loading.set(true);
        fixture.detectChanges();

        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
        // aria-busy + spinner are the load-bearing accessible cues. mat-button's own
        // `disabled` reflection is Material's concern — the directive's contract is the
        // ARIA semantics + the inserted spinner.
        expect(button.getAttribute('aria-busy')).toBe('true');
        expect(button.querySelector('mat-progress-spinner')).not.toBeNull();
    });

    it('removes aria-busy when loading flips back off', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.loading.set(true);
        fixture.detectChanges();
        fixture.componentInstance.loading.set(false);
        fixture.detectChanges();

        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
        expect(button.hasAttribute('aria-busy')).toBe(false);
    });
});
