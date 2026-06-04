import { TestBed } from '@angular/core/testing';
import { Component, signal, type WritableSignal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { LibSidenavComponent } from './lib-sidenav.component';

@Component({
    standalone: true,
    imports: [LibSidenavComponent],
    template: `<lib-sidenav [opened]="opened()" (openedChange)="changes.push($event)" />`,
})
class HostComponent {
    opened: WritableSignal<boolean> = signal(false);
    changes: boolean[] = [];
}

describe('LibSidenavComponent', () => {
    const make = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const sidenav = fixture.debugElement.query(({ name }) => name === 'lib-sidenav')
            .componentInstance as LibSidenavComponent;
        return { fixture, sidenav };
    };

    it('open() opens and emits openedChange(true)', () => {
        const { fixture, sidenav } = make();
        sidenav.open();
        fixture.detectChanges();
        expect(fixture.componentInstance.changes).toEqual([true]);
        // Drawer reflects open state.
        expect(
            (fixture.nativeElement.querySelector('.lib-sidenav') as HTMLElement).classList.contains(
                'is-open',
            ),
        ).toBe(true);
    });

    it('close() is a no-op when already closed (no duplicate emit)', () => {
        const { fixture, sidenav } = make();
        sidenav.close();
        fixture.detectChanges();
        expect(fixture.componentInstance.changes).toEqual([]);
    });

    it('toggle() flips open state and emits each change', () => {
        const { fixture, sidenav } = make();
        sidenav.toggle();
        sidenav.toggle();
        fixture.detectChanges();
        expect(fixture.componentInstance.changes).toEqual([true, false]);
    });

    it('exposes the documented input signals with sensible defaults', () => {
        const { sidenav } = make();
        expect(sidenav.mode()).toBe('over');
        expect(sidenav.opened()).toBe(false);
        expect(sidenav.position()).toBe('start');
        expect(sidenav.disableClose()).toBe(false);
        expect(sidenav.autoFocus()).toBe(true);
        expect(sidenav.fixedInViewport()).toBe(false);
        expect(sidenav.fixedTopGap()).toBe(0);
        expect(sidenav.fixedBottomGap()).toBe(0);
        expect(sidenav.sections()).toEqual([]);
    });

    void signal;
});
