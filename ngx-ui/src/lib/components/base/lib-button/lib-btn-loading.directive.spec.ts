import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { LibBtnDirective } from './lib-btn.directive';

@Component({
    standalone: true,
    imports: [LibBtnDirective, LibBtnDirective],
    template: `<button appearance="text" libBtn [loading]="loading()" [loadingLabel]="label()">
        Submit
    </button>`,
})
class HostComponent {
    loading = signal(false);
    label = signal('');
}

@Component({
    standalone: true,
    imports: [LibBtnDirective],
    template: `<button appearance="text" libBtn [loading]="loading()" [disabled]="disabled()">
        Join
    </button>`,
})
class DisabledHostComponent {
    loading = signal(false);
    disabled = signal(true);
}

describe('LibBtnLoadingDirective (via libBtn host)', () => {
    it('does not show the spinner or set aria-busy by default', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();

        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
        expect(button.hasAttribute('aria-busy')).toBe(false);
        expect(button.querySelector('lib-spinner')).toBeNull();
        expect(button.disabled).toBe(false);
    });

    it('sets aria-busy="true" and renders the spinner when loading flips on', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.loading.set(true);
        fixture.detectChanges();

        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
        // aria-busy + spinner are the load-bearing accessible cues; the directive's
        // contract is the ARIA semantics + the inserted spinner.
        expect(button.getAttribute('aria-busy')).toBe('true');
        expect(button.querySelector('lib-spinner')).not.toBeNull();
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

    it('does not clobber a [disabled] binding that is true at first render', () => {
        // Regression: the init effect ran hideLoading() with nothing saved and
        // removed the disabled attribute a template binding had just set.
        TestBed.configureTestingModule({ imports: [DisabledHostComponent] });
        const fixture = TestBed.createComponent(DisabledHostComponent);
        fixture.detectChanges();

        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
        expect(button.disabled).toBe(true);
    });

    it('restores the bound disabled state after a loading cycle', () => {
        TestBed.configureTestingModule({ imports: [DisabledHostComponent] });
        const fixture = TestBed.createComponent(DisabledHostComponent);
        fixture.detectChanges();
        fixture.componentInstance.loading.set(true);
        fixture.detectChanges();
        fixture.componentInstance.loading.set(false);
        fixture.detectChanges();

        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
        expect(button.disabled).toBe(true);
    });
});
