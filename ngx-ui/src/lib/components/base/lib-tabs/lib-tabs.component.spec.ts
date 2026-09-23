import { Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import { LibTabsComponent, LibTabComponent } from './lib-tabs.component';
import { LibDialogRef } from '../../../services/responsive-dialog/lib-dialog-ref';

@Component({
    standalone: true,
    imports: [LibTabsComponent, LibTabComponent],
    template: `
        <lib-tabs [(selectedIndex)]="index">
            <lib-tab label="One"><p class="body">First</p></lib-tab>
            <lib-tab label="Two"><p class="body">Second</p></lib-tab>
        </lib-tabs>
    `,
})
class HostComponent {
    index = signal(0);
}

@Component({
    standalone: true,
    imports: [LibTabsComponent, LibTabComponent],
    template: `
        <lib-tabs [(selectedIndex)]="index" [stableHeight]="stable()">
            <lib-tab label="One" [keepAlive]="keepAlive()"><p class="body">First</p></lib-tab>
            <lib-tab label="Two"><p class="body">Second</p></lib-tab>
        </lib-tabs>
    `,
})
class StableHostComponent {
    index = signal(0);
    stable = signal<boolean | undefined>(true);
    keepAlive = signal<boolean | undefined>(undefined);
}

/** Captures the observer lib-tabs creates so a spec can report panel sizes. */
class FakeResizeObserver {
    static last: FakeResizeObserver | null = null;
    readonly observed = new Set<Element>();
    constructor(private readonly callback: ResizeObserverCallback) {
        FakeResizeObserver.last = this;
    }
    observe(el: Element): void {
        this.observed.add(el);
    }
    unobserve(el: Element): void {
        this.observed.delete(el);
    }
    disconnect(): void {
        this.observed.clear();
    }
    report(target: Element, blockSize: number, inlineSize = 400): void {
        const entry = {
            target,
            borderBoxSize: [{ blockSize, inlineSize }],
        } as unknown as ResizeObserverEntry;
        this.callback([entry], this as unknown as ResizeObserver);
    }
}

const selectTab = (fixture: ComponentFixture<unknown>, index: number) => {
    const tabs = (fixture.nativeElement as HTMLElement).querySelectorAll('.lib-tabs__tab');
    tabs[index].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    fixture.detectChanges();
};

const activePanel = (fixture: ComponentFixture<unknown>) =>
    (fixture.nativeElement as HTMLElement).querySelector('.lib-tabs__panel:not([inert])')!;

const panelsMinHeight = (fixture: ComponentFixture<unknown>) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.lib-tabs__panels')!.style
        .minHeight;

describe('LibTabsComponent', () => {
    const make = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        return fixture;
    };

    it('renders one tab button per lib-tab with the active panel only', () => {
        const fixture = make();
        const tabs = fixture.nativeElement.querySelectorAll('.lib-tabs__tab');
        expect(tabs.length).toBe(2);
        expect(fixture.nativeElement.querySelector('.body').textContent).toBe('First');
    });

    it('clicking a tab switches the active panel and two-way binds the index', () => {
        const fixture = make();
        const tabs = fixture.nativeElement.querySelectorAll(
            '.lib-tabs__tab',
        ) as NodeListOf<HTMLButtonElement>;
        // Angular Aria's TabList selects on pointerdown (a real click implies
        // it; element.click() alone doesn't synthesize pointer events here).
        tabs[1].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        fixture.detectChanges();
        expect(fixture.componentInstance.index()).toBe(1);
        expect(fixture.nativeElement.querySelector('.body').textContent).toBe('Second');
        expect(tabs[1].getAttribute('aria-selected')).toBe('true');
    });

    it('uses ARIA tablist/tab/tabpanel roles', () => {
        const fixture = make();
        expect(fixture.nativeElement.querySelector('[role=tablist]')).toBeTruthy();
        expect(fixture.nativeElement.querySelector('[role=tabpanel]')).toBeTruthy();
    });

    describe('stable height', () => {
        const realResizeObserver = globalThis.ResizeObserver;
        beforeEach(() => {
            FakeResizeObserver.last = null;
            globalThis.ResizeObserver = FakeResizeObserver as unknown as typeof ResizeObserver;
        });
        afterEach(() => {
            globalThis.ResizeObserver = realResizeObserver;
        });

        const makeStable = (providers: unknown[] = []) => {
            TestBed.configureTestingModule({
                imports: [StableHostComponent],
                providers: providers as never[],
            });
            const fixture = TestBed.createComponent(StableHostComponent);
            fixture.detectChanges();
            return fixture;
        };

        it('holds the panel area at the tallest panel seen, so a switch never shrinks it', () => {
            const fixture = makeStable();
            const observer = FakeResizeObserver.last!;
            expect(observer.observed.size).toBe(2);

            observer.report(activePanel(fixture), 240);
            fixture.detectChanges();
            expect(panelsMinHeight(fixture)).toBe('240px');

            selectTab(fixture, 1);
            // The new panel measures shorter (or empty, mid-render) — no shrink.
            observer.report(activePanel(fixture), 16);
            observer.report(activePanel(fixture), 120);
            fixture.detectChanges();
            expect(panelsMinHeight(fixture)).toBe('240px');

            // A taller panel raises the floor.
            observer.report(activePanel(fixture), 320);
            fixture.detectChanges();
            expect(panelsMinHeight(fixture)).toBe('320px');

            // Inactive (display: none) panels are ignored.
            const inactive = fixture.nativeElement.querySelector('.lib-tabs__panel[inert]');
            observer.report(inactive, 0, 0);
            fixture.detectChanges();
            expect(panelsMinHeight(fixture)).toBe('320px');
        });

        it('starts the max over when the panel width changes (viewport resize)', () => {
            const fixture = makeStable();
            const observer = FakeResizeObserver.last!;
            observer.report(activePanel(fixture), 300, 600);
            observer.report(activePanel(fixture), 420, 360);
            fixture.detectChanges();
            expect(panelsMinHeight(fixture)).toBe('420px');
            observer.report(activePanel(fixture), 280, 600);
            fixture.detectChanges();
            expect(panelsMinHeight(fixture)).toBe('280px');
        });

        it('keeps a visited panel rendered (hidden and inert) by default', () => {
            const fixture = makeStable();
            selectTab(fixture, 1);
            const bodies = [...fixture.nativeElement.querySelectorAll('.body')] as HTMLElement[];
            expect(bodies.map(b => b.textContent)).toEqual(['First', 'Second']);
            expect(bodies[0].closest('.lib-tabs__panel')!.hasAttribute('inert')).toBe(true);
            expect(bodies[1].closest('.lib-tabs__panel')!.hasAttribute('inert')).toBe(false);
        });

        it('an explicit [keepAlive]="false" tears that panel down on leave', () => {
            const fixture = makeStable();
            fixture.componentInstance.keepAlive.set(false);
            fixture.detectChanges();
            selectTab(fixture, 1);
            const bodies = [...fixture.nativeElement.querySelectorAll('.body')] as HTMLElement[];
            expect(bodies.map(b => b.textContent)).toEqual(['Second']);
        });

        it('[keepAlive] preserves content even without a stable height', () => {
            const fixture = makeStable();
            fixture.componentInstance.stable.set(false);
            fixture.componentInstance.keepAlive.set(true);
            fixture.detectChanges();
            selectTab(fixture, 1);
            expect(fixture.nativeElement.textContent).toContain('First');
            expect(panelsMinHeight(fixture)).toBe('');
        });

        it('is on by default inside a dialog, and an explicit false still wins', () => {
            const fixture = makeStable([{ provide: LibDialogRef, useValue: {} }]);
            const host = fixture.nativeElement.querySelector('lib-tabs') as HTMLElement;
            fixture.componentInstance.stable.set(undefined);
            fixture.detectChanges();
            expect(host.classList).toContain('lib-tabs--stable');

            fixture.componentInstance.stable.set(false);
            fixture.detectChanges();
            expect(host.classList).not.toContain('lib-tabs--stable');
        });

        it('is off by default outside a dialog: only the active panel is rendered', () => {
            const fixture = makeStable();
            fixture.componentInstance.stable.set(undefined);
            fixture.detectChanges();
            expect(fixture.nativeElement.querySelector('lib-tabs').classList).not.toContain(
                'lib-tabs--stable',
            );
            selectTab(fixture, 1);
            expect(fixture.nativeElement.textContent).not.toContain('First');
        });
    });
});
