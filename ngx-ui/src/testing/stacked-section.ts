import type { ComponentFixture } from '@angular/core/testing';

/**
 * Make a `[libStackedSection]` overflow under jsdom, which lays nothing out,
 * so the section becomes the tab stop it is in a browser.
 *
 * The section decides whether it is a tab stop from `scrollHeight` against
 * `clientHeight`, both 0 under jsdom. This pretends the section holds
 * `scrollHeight` of content in a `clientHeight`-tall box, then renders.
 *
 * The directive re-checks overflow from `afterEveryRender`, and Angular runs
 * those hooks only on a tick that refreshed a view, so the fixture's root
 * view is marked dirty first; in a browser the ResizeObserver on the section
 * does the re-check instead. The second `detectChanges()` renders whatever
 * the re-check changed. The directive's own spec drives the observer instead
 * (`lib-stacked-sections.directive.spec.ts`).
 */
export function pretendSectionOverflow(
    fixture: ComponentFixture<unknown>,
    section: HTMLElement,
    scrollHeight: number,
    clientHeight: number,
): void {
    Object.defineProperty(section, 'scrollHeight', { configurable: true, get: () => scrollHeight });
    Object.defineProperty(section, 'clientHeight', { configurable: true, get: () => clientHeight });
    fixture.componentRef.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    fixture.detectChanges();
}
