import type { ComponentFixture } from '@angular/core/testing';

/**
 * jsdom lays nothing out, so a `[libStackedSection]` never sees its rows
 * overflow and is never a tab stop in a spec. Pretend the section's content is
 * `scrollHeight` tall in a `clientHeight` box and render once more.
 *
 * The directive re-checks overflow from `afterEveryRender`, and Angular runs
 * those hooks only on a tick that refreshed a view, so the fixture's root view
 * is marked dirty first; in a browser the ResizeObserver on the section does
 * the re-check instead. Mirrors `pretendSize` in the library's own spec
 * (`libs/ngx-ui/src/lib/components/base/lib-stacked-sections/`).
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
