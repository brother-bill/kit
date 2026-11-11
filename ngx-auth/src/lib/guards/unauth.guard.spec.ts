import { TestBed } from '@angular/core/testing';
import type { UrlTree } from '@angular/router';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom, of } from 'rxjs';
import { AUTH_CONFIG } from '../auth-config.token';
import { AuthService } from '../auth.service';
import { UnauthGuard } from './unauth.guard';

// The outage case (waiting for a definitive answer) is shared with AuthGuard
// in auth.guard.spec.ts; these pin the verdict once auth has resolved.
describe('UnauthGuard', () => {
    afterEach(() => TestBed.resetTestingModule());

    function run(isSignedIn: boolean, signedInRedirectUrl?: string | null) {
        TestBed.configureTestingModule({
            providers: [
                provideRouter([]),
                { provide: AuthService, useValue: { authResolved$: of({ isSignedIn }) } },
                ...(signedInRedirectUrl === null
                    ? []
                    : [
                          {
                              provide: AUTH_CONFIG,
                              useValue: { apiBaseUrl: '', signedInRedirectUrl },
                          },
                      ]),
            ],
        });
        return TestBed.runInInjectionContext(() => firstValueFrom(UnauthGuard()));
    }

    function url(result: boolean | UrlTree) {
        expect(result).not.toBe(true);
        return TestBed.inject(Router).serializeUrl(result as UrlTree);
    }

    it('lets a signed-out user through', async () => {
        expect(await run(false, '/home')).toBe(true);
    });

    it("redirects a signed-in user to the app's signed-in landing page", async () => {
        expect(url(await run(true, '/home?tab=1'))).toBe('/home?tab=1');
    });

    it('falls back to /transactions when the config names no landing page', async () => {
        expect(url(await run(true))).toBe('/transactions');
    });

    it('falls back to /transactions when no auth config is provided', async () => {
        expect(url(await run(true, null))).toBe('/transactions');
    });
});
