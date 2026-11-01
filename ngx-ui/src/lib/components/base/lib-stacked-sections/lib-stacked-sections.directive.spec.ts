import { Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    LibStackedSectionDirective,
    LibStackedSectionHeaderDirective,
    LibStackedSectionsDirective,
} from './lib-stacked-sections.directive';

/** Captures the observers the sections create so a spec can report sizes. */
class FakeResizeObserver {
    static all: FakeResizeObserver[] = [];
    readonly observed = new Set<Element>();
    constructor(private readonly callback: ResizeObserverCallback) {
        FakeResizeObserver.all.push(this);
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
    report(target: Element, blockSize: number, inlineSize = 320): void {
        const entry = {
            target,
            borderBoxSize: [{ blockSize, inlineSize }],
            contentRect: { height: blockSize, width: inlineSize },
        } as unknown as ResizeObserverEntry;
        this.callback([entry], this as unknown as ResizeObserver);
    }
    /** The observer watching `el`. */
    static of(el: Element): FakeResizeObserver {
        const observer = FakeResizeObserver.all.find(o => o.observed.has(el));
        if (!observer) throw new Error('no observer watches the element');
        return observer;
    }
}

@Component({
    standalone: true,
    imports: [LibStackedSectionsDirective, LibStackedSectionDirective, LibStackedSectionHeaderDirective],
    template: `
        <div libStackedSections class="stack" style="block-size: 200px">
            <div libStackedSection class="labeled" label="Open posts">
                @for (row of rows(); track row) {
                    <div class="row">{{ row }}</div>
                }
            </div>
            <div libStackedSection class="headed">
                <h3 libStackedSectionHeader class="header">Archived</h3>
                <div class="row">Archived one</div>
            </div>
            <div libStackedSection class="own-id" labelledBy="elsewhere">
                <h3 libStackedSectionHeader id="kept-id">Ignored by the name</h3>
                <div class="row">Row</div>
            </div>
            <div libStackedSection class="both" label="Wins">
                <h3 libStackedSectionHeader>Loses</h3>
                <div class="row">Row</div>
            </div>
            <div
                libStackedSection
                class="selected"
                label="Selected rows"
                rowSelector=".post"
                style="--lib-section-row-height: 2.5rem">
                <h3 libStackedSectionHeader>Posts</h3>
                <p class="empty">Nothing yet</p>
                @for (post of posts(); track post) {
                    <article class="post">{{ post }}</article>
                }
            </div>
            <div libStackedSection class="contained" label="Contained" containOverscroll>
                <div class="row">Row</div>
            </div>
        </div>
        <p id="elsewhere">External name</p>
    `,
})
class HostComponent {
    rows = signal(['one', 'two', 'three']);
    posts = signal<string[]>([]);
}

@Component({
    standalone: true,
    imports: [LibStackedSectionsDirective, LibStackedSectionDirective],
    template: `
        <div libStackedSections>
            <div libStackedSection class="unnamed"><div class="row">Row</div></div>
        </div>
    `,
})
class UnnamedHostComponent {}

const q = <T extends HTMLElement>(fixture: ComponentFixture<unknown>, selector: string): T => {
    const el = (fixture.nativeElement as HTMLElement).querySelector<T>(selector);
    if (!el) throw new Error(`missing ${selector}`);
    return el;
};

/** jsdom lays nothing out; pretend the section's content is `scrollHeight` tall in a `clientHeight` box. */
const pretendSize = (el: HTMLElement, scrollHeight: number, clientHeight: number) => {
    Object.defineProperty(el, 'scrollHeight', { configurable: true, get: () => scrollHeight });
    Object.defineProperty(el, 'clientHeight', { configurable: true, get: () => clientHeight });
};

describe('LibStackedSectionsDirective', () => {
    const realResizeObserver = globalThis.ResizeObserver;
    beforeEach(() => {
        FakeResizeObserver.all = [];
        globalThis.ResizeObserver = FakeResizeObserver as unknown as typeof ResizeObserver;
    });
    afterEach(() => {
        globalThis.ResizeObserver = realResizeObserver;
        vi.restoreAllMocks();
    });

    const make = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        return fixture;
    };

    it('marks the container and each section with the classes the stylesheet keys off', () => {
        const fixture = make();
        expect(q(fixture, '.stack').classList.contains('lib-stacked-sections')).toBe(true);
        const section = q(fixture, '.labeled');
        expect(section.classList.contains('lib-stacked-section')).toBe(true);
        expect(section.getAttribute('role')).toBe('region');
        expect(q(fixture, '.header').classList.contains('lib-stacked-section__header')).toBe(true);
    });

    describe('accessible name', () => {
        it('uses `label` as aria-label', () => {
            const fixture = make();
            const section = q(fixture, '.labeled');
            expect(section.getAttribute('aria-label')).toBe('Open posts');
            expect(section.hasAttribute('aria-labelledby')).toBe(false);
        });

        it('names the region by its header child, assigning the header an id', () => {
            const fixture = make();
            const section = q(fixture, '.headed');
            const header = q(fixture, '.header');
            expect(header.id).toMatch(/^lib-stacked-section-header-/);
            expect(section.getAttribute('aria-labelledby')).toBe(header.id);
            expect(section.hasAttribute('aria-label')).toBe(false);
        });

        it('keeps a header id the consumer set, and lets `labelledBy` win over the header', () => {
            const fixture = make();
            expect(q(fixture, '#kept-id').id).toBe('kept-id');
            expect(q(fixture, '.own-id').getAttribute('aria-labelledby')).toBe('elsewhere');
        });

        it('lets `label` win over the header', () => {
            const fixture = make();
            const section = q(fixture, '.both');
            expect(section.getAttribute('aria-label')).toBe('Wins');
            expect(section.hasAttribute('aria-labelledby')).toBe(false);
        });

        it('reports an unnamed region once in dev mode', () => {
            const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
            TestBed.configureTestingModule({ imports: [UnnamedHostComponent] });
            const fixture = TestBed.createComponent(UnnamedHostComponent);
            fixture.detectChanges();
            fixture.detectChanges();
            const calls = error.mock.calls.filter(([message]) =>
                String(message).includes('[libStackedSection]'),
            );
            expect(calls).toHaveLength(1);
            expect(calls[0][1]).toBe(q(fixture, '.unnamed'));
        });
    });

    describe('floor', () => {
        it('writes the measured first-row and header heights for the stylesheet floor', () => {
            const fixture = make();
            const section = q(fixture, '.headed');
            const header = q(fixture, '.header');
            const row = q(fixture, '.headed .row');
            const observer = FakeResizeObserver.of(section);
            expect(observer.observed.has(header)).toBe(true);
            expect(observer.observed.has(row)).toBe(true);

            observer.report(row, 36);
            observer.report(header, 28);
            fixture.detectChanges();
            expect(section.style.getPropertyValue('--lib-section-measured-row-height')).toBe('36px');
            expect(section.style.getPropertyValue('--lib-section-header-height')).toBe('28px');

            // No header: nothing is written for it, so the calc's 0px fallback applies.
            const labeled = q(fixture, '.labeled');
            expect(labeled.style.getPropertyValue('--lib-section-header-height')).toBe('');
        });

        it('follows the first row when the list re-renders', () => {
            const fixture = make();
            const section = q(fixture, '.labeled');
            const first = q(fixture, '.labeled .row');
            const observer = FakeResizeObserver.of(section);
            expect(observer.observed.has(first)).toBe(true);

            observer.report(first, 36);
            fixture.detectChanges();
            expect(section.style.getPropertyValue('--lib-section-measured-row-height')).toBe('36px');

            fixture.componentInstance.rows.set(['four', 'five']);
            fixture.detectChanges();
            const next = q(fixture, '.labeled .row');
            expect(next).not.toBe(first);
            expect(observer.observed.has(first)).toBe(false);
            expect(observer.observed.has(next)).toBe(true);

            observer.report(next, 52);
            fixture.detectChanges();
            expect(section.style.getPropertyValue('--lib-section-measured-row-height')).toBe('52px');

            // An emptied list: nothing measurable, the measurement is withdrawn.
            fixture.componentInstance.rows.set([]);
            fixture.detectChanges();
            expect(section.style.getPropertyValue('--lib-section-measured-row-height')).toBe('');
        });

        it('measures the first `rowSelector` match, and leaves `--lib-section-row-height` to the consumer when there is none', () => {
            const fixture = make();
            const section = q(fixture, '.selected');
            const observer = FakeResizeObserver.of(section);
            // `.empty` is the first child after the header, but not a row.
            expect(observer.observed.has(q(fixture, '.empty'))).toBe(false);
            expect(section.style.getPropertyValue('--lib-section-measured-row-height')).toBe('');
            expect(section.style.getPropertyValue('--lib-section-row-height')).toBe('2.5rem');

            fixture.componentInstance.posts.set(['a', 'b']);
            fixture.detectChanges();
            const post = q(fixture, '.selected .post');
            expect(observer.observed.has(post)).toBe(true);
            observer.report(post, 44);
            fixture.detectChanges();
            expect(section.style.getPropertyValue('--lib-section-measured-row-height')).toBe('44px');
            expect(section.style.getPropertyValue('--lib-section-row-height')).toBe('2.5rem');
        });
    });

    describe('keyboard reach', () => {
        it('is a tab stop only while its rows overflow', () => {
            const fixture = make();
            const section = q(fixture, '.labeled');
            expect(section.hasAttribute('tabindex')).toBe(false);

            pretendSize(section, 300, 120);
            FakeResizeObserver.of(section).report(section, 120);
            fixture.detectChanges();
            expect(section.getAttribute('tabindex')).toBe('0');

            pretendSize(section, 120, 120);
            FakeResizeObserver.of(section).report(section, 120);
            fixture.detectChanges();
            expect(section.hasAttribute('tabindex')).toBe(false);
        });

        it('re-checks overflow after a render, without a resize of its own box', () => {
            const fixture = make();
            const section = q(fixture, '.labeled');
            pretendSize(section, 300, 120);
            fixture.componentInstance.rows.set(['one', 'two', 'three', 'four', 'five']);
            fixture.detectChanges();
            fixture.detectChanges();
            expect(section.getAttribute('tabindex')).toBe('0');
        });

        it('handles no key of its own', () => {
            const fixture = make();
            const section = q(fixture, '.labeled');
            pretendSize(section, 300, 120);
            FakeResizeObserver.of(section).report(section, 120);
            fixture.detectChanges();
            section.focus();
            for (const key of ['ArrowDown', 'PageDown', ' ', 'End']) {
                const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
                section.dispatchEvent(event);
                expect(event.defaultPrevented).toBe(false);
            }
        });
    });

    it('opts into contained overscroll with `containOverscroll`', () => {
        const fixture = make();
        expect(q(fixture, '.contained').classList.contains('lib-stacked-section--contain')).toBe(true);
        expect(q(fixture, '.labeled').classList.contains('lib-stacked-section--contain')).toBe(false);
    });

    it('stops observing on destroy', () => {
        const fixture = make();
        const section = q(fixture, '.headed');
        const observer = FakeResizeObserver.of(section);
        fixture.destroy();
        expect(observer.observed.size).toBe(0);
    });
});
