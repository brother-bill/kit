import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { LibLiveDotComponent, type LibLiveDotState } from './lib-live-dot.component';

@Component({
    standalone: true,
    imports: [LibLiveDotComponent],
    template: `<lib-live-dot [state]="state()" [label]="label()" [showLabel]="showLabel()" />`,
})
class HostComponent {
    state = signal<LibLiveDotState>('nominal');
    label = signal('temple-of-taha-wsl online');
    showLabel = signal(true);
}

describe('LibLiveDotComponent', () => {
    const setup = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        return {
            fixture,
            host: fixture.componentInstance,
            lamp: () => fixture.nativeElement.querySelector('.lib-live-dot__lamp') as HTMLElement,
            visibleLabel: () =>
                fixture.nativeElement.querySelector('.lib-live-dot__label') as HTMLElement | null,
            srLabel: () => fixture.nativeElement.querySelector('.lib-live-dot__sr') as HTMLElement | null,
        };
    };

    it('renders the label beside the lamp by default', () => {
        const { visibleLabel } = setup();
        expect(visibleLabel()!.textContent!.trim()).toBe('temple-of-taha-wsl online');
    });

    it('keeps the label reachable when it is not rendered visibly', () => {
        // The whole point of the component: there is no configuration in which
        // the meaning exists only in the colour (WCAG 2.2 AA 1.4.1).
        const { fixture, host, visibleLabel, srLabel } = setup();
        host.showLabel.set(false);
        fixture.detectChanges();

        expect(visibleLabel()).toBeNull();
        expect(srLabel()!.textContent!.trim()).toBe('temple-of-taha-wsl online');
    });

    it('hides the lamp itself from assistive tech, since the label carries the meaning', () => {
        const { lamp } = setup();
        expect(lamp().getAttribute('aria-hidden')).toBe('true');
    });

    it('puts the state on the lamp so one rule per state can style it', () => {
        const { fixture, host, lamp } = setup();
        for (const state of ['nominal', 'attention', 'fault', 'idle', 'offline'] as const) {
            host.state.set(state);
            fixture.detectChanges();
            expect(lamp().getAttribute('data-state')).toBe(state);
        }
    });

    it('accepts the string "false" for showLabel, as an attribute binding gives', () => {
        TestBed.configureTestingModule({ imports: [StringAttrHost] });
        const fixture = TestBed.createComponent(StringAttrHost);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.lib-live-dot__label')).toBeNull();
        expect(fixture.nativeElement.querySelector('.lib-live-dot__sr')).not.toBeNull();
    });
});

@Component({
    standalone: true,
    imports: [LibLiveDotComponent],
    template: `<lib-live-dot state="idle" label="Idle" showLabel="false" />`,
})
class StringAttrHost {}
