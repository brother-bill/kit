import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ActivatedRouteSnapshot } from '@angular/router';
import { Router, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RouteSeo } from './route-seo';
import { RouteSeoService, provideRouteSeo, resolveRouteSeo, urlPath } from './route-seo.service';

@Component({ standalone: true, template: '' })
class BlankComponent {}

const NOINDEX = 'noindex, nofollow';
const HOME: RouteSeo = { title: 'Example — home', canonical: 'https://example.com/', robots: 'index, follow' };
const HELP: RouteSeo = { title: 'Example — help', canonical: 'https://example.com/help', robots: 'index, follow' };
const SHELL: RouteSeo = { robots: NOINDEX };
const ARTICLE_PLACEHOLDER: RouteSeo = { title: 'Example — wiki', robots: 'index, follow' };
const ARTICLE: RouteSeo = {
    title: 'Example — Rules',
    canonical: 'https://example.com/wiki/rules',
    robots: 'index, follow',
};
const NOT_FOUND: RouteSeo = { title: 'Example — not found', robots: NOINDEX };

const canonical = (): string | null =>
    document.head.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? null;
const robots = (): string | null => document.head.querySelector('meta[name="robots"]')?.getAttribute('content') ?? null;

function clearHead(): void {
    for (const selector of ['meta[name="description"]', 'meta[name="robots"]', 'link[rel="canonical"]']) {
        document.head.querySelectorAll(selector).forEach(element => element.remove());
    }
}

/**
 * The wiring, not the pieces. If `provideRouteSeo()` ever stops starting the
 * service, every `apply` spec still passes and the head simply never changes,
 * which is the failure this covers.
 */
describe('provideRouteSeo', () => {
    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                provideRouter([
                    { path: '', component: BlankComponent, data: { seo: HOME } },
                    {
                        path: 'admin',
                        component: BlankComponent,
                        data: { seo: SHELL },
                        // Non-empty child path: the case Angular's own data
                        // inheritance drops.
                        children: [{ path: 'board', component: BlankComponent }],
                    },
                ]),
                provideRouteSeo(),
            ],
        });
    });

    afterEach(clearHead);

    it('applies the route head on the first navigation', async () => {
        await TestBed.inject(Router).navigateByUrl('/');

        expect(document.title).toBe('Example — home');
        expect(robots()).toBe('index, follow');
        expect(canonical()).toBe('https://example.com/');
    });

    it('carries a parent’s noindex to a child and drops the canonical with it', async () => {
        const router = TestBed.inject(Router);
        await router.navigateByUrl('/');
        await router.navigateByUrl('/admin/board');

        expect(robots()).toBe(NOINDEX);
        expect(canonical()).toBeNull();
    });

    it('subscribes once however often start() is called', async () => {
        TestBed.inject(RouteSeoService).start();
        await TestBed.inject(Router).navigateByUrl('/');
        expect(document.head.querySelectorAll('link[rel="canonical"]').length).toBe(1);
    });
});

/**
 * A head that only a response can supply belongs to the URL it was asked for.
 * These pin the rules that keep a late answer from landing on whatever page
 * the visitor reached in the meantime.
 */
describe('RouteSeoService.resolvedFor', () => {
    let releaseGuard: (allow: boolean) => void = () => undefined;
    /** Resolves once the slow route's guard is running: the navigation is mid-flight. */
    let guardRunning: Promise<void> = Promise.resolve();
    let guardReached: () => void = () => undefined;

    beforeEach(() => {
        guardRunning = new Promise(resolve => (guardReached = resolve));
        TestBed.configureTestingModule({
            providers: [
                provideRouter([
                    { path: 'wiki/:slug', component: BlankComponent, data: { seo: ARTICLE_PLACEHOLDER } },
                    { path: 'help', component: BlankComponent, data: { seo: HELP } },
                    {
                        // A navigation that waits on a guard: "mid-navigation".
                        path: 'slow',
                        component: BlankComponent,
                        data: { seo: { title: 'Example — slow', robots: NOINDEX } },
                        canActivate: [
                            () =>
                                new Promise<boolean>(resolve => {
                                    releaseGuard = resolve;
                                    guardReached();
                                }),
                        ],
                    },
                ]),
                provideRouteSeo(),
            ],
        });
    });

    afterEach(clearHead);

    it('applies a claim for the current path at once, replacing the route data whole', async () => {
        await TestBed.inject(Router).navigateByUrl('/wiki/rules');
        expect(canonical()).toBeNull();

        TestBed.inject(RouteSeoService).resolvedFor('/wiki/rules', ARTICLE);
        expect(document.title).toBe('Example — Rules');
        expect(canonical()).toBe('https://example.com/wiki/rules');
    });

    it('drops a claim for a path the visitor has already left', async () => {
        const router = TestBed.inject(Router);
        await router.navigateByUrl('/help');
        TestBed.inject(RouteSeoService).resolvedFor('/wiki/rules', ARTICLE);
        expect(canonical()).toBe('https://example.com/help');

        // And it does not come back on a later navigation to that path either.
        await router.navigateByUrl('/wiki/rules');
        expect(canonical()).toBeNull();
    });

    it('does not let an unrelated late response erase the current claim', async () => {
        const router = TestBed.inject(Router);
        const seo = TestBed.inject(RouteSeoService);
        await router.navigateByUrl('/wiki/rules');
        seo.resolvedFor('/wiki/rules', ARTICLE);
        seo.resolvedFor('/wiki/old', NOT_FOUND);
        await router.navigateByUrl('/wiki/rules#building');
        expect(canonical()).toBe('https://example.com/wiki/rules');
        expect(robots()).toBe('index, follow');
    });

    it('holds a claim made mid-navigation, and applies it only if the navigation lands on its path', async () => {
        const router = TestBed.inject(Router);
        const seo = TestBed.inject(RouteSeoService);
        await router.navigateByUrl('/wiki/rules');

        const leaving = router.navigateByUrl('/slow');
        await guardRunning;
        seo.resolvedFor('/wiki/rules', ARTICLE);
        // Not applied while the navigation runs.
        expect(canonical()).toBeNull();
        releaseGuard(true);
        await leaving;
        expect(router.url).toBe('/slow');
        expect(robots()).toBe(NOINDEX);
        expect(canonical()).toBeNull();
    });

    it('applies a held claim when the navigation that held it is refused', async () => {
        const router = TestBed.inject(Router);
        const seo = TestBed.inject(RouteSeoService);
        await router.navigateByUrl('/wiki/rules');

        const leaving = router.navigateByUrl('/slow');
        await guardRunning;
        seo.resolvedFor('/wiki/rules', ARTICLE);
        releaseGuard(false);
        await leaving;
        expect(router.url).toBe('/wiki/rules');
        expect(canonical()).toBe('https://example.com/wiki/rules');
    });

    it('keeps the claim across a fragment navigation on the same path', async () => {
        const router = TestBed.inject(Router);
        await router.navigateByUrl('/wiki/rules');
        TestBed.inject(RouteSeoService).resolvedFor('/wiki/rules', ARTICLE);
        await router.navigateByUrl('/wiki/rules#building');
        expect(canonical()).toBe('https://example.com/wiki/rules');
        expect(robots()).toBe('index, follow');
    });

    it('lets go of a released claim, so the route data takes over again', async () => {
        const router = TestBed.inject(Router);
        const seo = TestBed.inject(RouteSeoService);
        await router.navigateByUrl('/wiki/rules');
        seo.resolvedFor('/wiki/rules', NOT_FOUND);
        expect(robots()).toBe(NOINDEX);

        seo.releaseResolved('/wiki/rules');
        await router.navigateByUrl('/wiki/rules#again');
        expect(robots()).toBe('index, follow');
    });
});

describe('urlPath', () => {
    it('reads the path without query or fragment', () => {
        expect(urlPath('/wiki/a?x=1#h')).toBe('/wiki/a');
        expect(urlPath('/wiki/a#h')).toBe('/wiki/a');
        expect(urlPath('/wiki/a')).toBe('/wiki/a');
    });
});

describe('resolveRouteSeo', () => {
    /**
     * A chain of snapshots, root first, carrying only the two fields the merge
     * reads. A real `ActivatedRouteSnapshot` needs a router to build and would
     * assert nothing extra.
     */
    interface FakeSnapshot {
        routeConfig: { data: { seo: object } } | null;
        firstChild: FakeSnapshot | null;
    }

    function chain(...data: (object | undefined)[]): ActivatedRouteSnapshot {
        const nodes: FakeSnapshot[] = data.map(seo => ({
            routeConfig: seo ? { data: { seo } } : null,
            firstChild: null,
        }));
        nodes.forEach((node, index) => (node.firstChild = nodes[index + 1] ?? null));
        return nodes[0] as unknown as ActivatedRouteSnapshot;
    }

    it('carries a parent’s noindex down to a child', () => {
        expect(resolveRouteSeo(chain(undefined, SHELL, undefined))).toEqual({ robots: NOINDEX });
    });

    it('lets a child override its parent', () => {
        expect(resolveRouteSeo(chain(undefined, SHELL, { title: 'Example — Board' }))).toEqual({
            title: 'Example — Board',
            robots: NOINDEX,
        });
    });

    it('resolves to nothing at all when no route declares any', () => {
        // Which `apply` reads as "remove everything": the safe direction.
        expect(resolveRouteSeo(chain(undefined))).toEqual({});
    });
});
