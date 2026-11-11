import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { CanActivateFn, Routes } from '@angular/router';
import { provideRouter, Router } from '@angular/router';
import { isRouteGuardedBy } from './route-guarded-by';

@Component({ template: '' })
class BlankComponent {}

const guard: CanActivateFn = () => true;
const otherGuard: CanActivateFn = () => true;

const routes: Routes = [
    { path: 'public', component: BlankComponent },
    { path: 'own', component: BlankComponent, canActivate: [otherGuard, guard] },
    { path: 'other', component: BlankComponent, canActivate: [otherGuard] },
    {
        path: 'parent-activate',
        canActivate: [guard],
        children: [{ path: 'child', component: BlankComponent }],
    },
    {
        path: 'parent-child',
        canActivateChild: [guard],
        children: [
            {
                path: 'mid',
                children: [{ path: 'leaf', component: BlankComponent }],
            },
        ],
    },
    // canActivateChild guards a route's children, never the route itself.
    { path: 'leaf-child-guard', component: BlankComponent, canActivateChild: [guard] },
    // A guard on a sibling branch does not guard the page on screen.
    {
        path: 'siblings',
        children: [
            { path: 'guarded', component: BlankComponent, canActivate: [guard] },
            { path: 'open', component: BlankComponent },
        ],
    },
];

describe('isRouteGuardedBy', () => {
    let router: Router;

    beforeEach(() => {
        TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
        router = TestBed.inject(Router);
    });

    afterEach(() => TestBed.resetTestingModule());

    async function at(url: string) {
        expect(await router.navigateByUrl(url)).toBe(true);
        return isRouteGuardedBy(router, guard);
    }

    it('is false before any navigation', () => {
        expect(isRouteGuardedBy(router, guard)).toBe(false);
    });

    it("is true for the route's own canActivate", async () => {
        expect(await at('/own')).toBe(true);
    });

    it('is false for an unguarded route', async () => {
        expect(await at('/public')).toBe(false);
    });

    it('is false when only a different guard is on the route', async () => {
        expect(await at('/other')).toBe(false);
    });

    it("is true for an ancestor's canActivate", async () => {
        expect(await at('/parent-activate/child')).toBe(true);
    });

    it("is true for an ancestor's canActivateChild, however deep the page", async () => {
        expect(await at('/parent-child/mid/leaf')).toBe(true);
    });

    it("is false for canActivateChild on the page's own route", async () => {
        expect(await at('/leaf-child-guard')).toBe(false);
    });

    it('is false when the guard sits on a sibling branch', async () => {
        expect(await at('/siblings/open')).toBe(false);
        expect(await at('/siblings/guarded')).toBe(true);
    });

    it('follows the current navigation, not an earlier one', async () => {
        expect(await at('/own')).toBe(true);
        expect(await at('/public')).toBe(false);
    });
});
