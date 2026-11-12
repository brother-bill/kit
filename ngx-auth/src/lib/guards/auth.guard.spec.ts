import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { AuthService as GeneratedAuthService } from '@singularity/contracts/angular';
import { ApiAvailabilityService } from '@singularity/ngx-utils';
import type { ApiAvailabilityState } from '@singularity/ngx-utils';
import { firstValueFrom, Subject } from 'rxjs';
import { AUTH_CONFIG } from '../auth-config.token';
import { AuthService } from '../auth.service';
import type { CurrentUser } from '../auth.service';
import { AuthGuard } from './auth.guard';
import { UnauthGuard } from './unauth.guard';

describe.each([
    ['AuthGuard', AuthGuard],
    ['UnauthGuard', UnauthGuard],
] as const)('%s', (name, guard) => {
    afterEach(() => TestBed.resetTestingModule());
    it.each([true, false])(
        'waits through an outage until signed in = %s is definitive',
        async signedIn => {
            const state = signal<ApiAvailabilityState>('outage');
            const first = new Subject<CurrentUser>();
            const retry = new Subject<CurrentUser>();
            let calls = 0;
            TestBed.configureTestingModule({
                providers: [
                    provideHttpClient(),
                    provideRouter([]),
                    {
                        provide: AUTH_CONFIG,
                        useValue: { apiBaseUrl: '', signedInRedirectUrl: '/home' },
                    },
                    { provide: ApiAvailabilityService, useValue: { state } },
                    {
                        provide: GeneratedAuthService,
                        useValue: { getCurrentUser: () => (++calls === 1 ? first : retry) },
                    },
                ],
            });
            await TestBed.inject(AuthService).initAuth();
            TestBed.tick();
            let settled = false;
            const verdict = TestBed.runInInjectionContext(() => firstValueFrom(guard())).then(
                result => {
                    settled = true;
                    return result;
                },
            );
            first.error(new HttpErrorResponse({ status: 502 }));
            await Promise.resolve();
            expect(settled).toBe(false);
            state.set('available');
            TestBed.tick();
            expect(settled).toBe(false);
            if (signedIn) retry.next({ id: 1, email: '', name: '', created_at: '' });
            else retry.error(new HttpErrorResponse({ status: 401 }));
            const result = await verdict;
            if (signedIn === (name === 'AuthGuard')) expect(result).toBe(true);
            else
                expect(
                    TestBed.inject(Router).serializeUrl(result as Exclude<typeof result, boolean>),
                ).toBe(signedIn ? '/home' : '/');
        },
    );
});
