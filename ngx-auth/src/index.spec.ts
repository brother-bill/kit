import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
// The package's public entry, as an app reaches it (`@singularity/ngx-auth`).
import { AUTH_BROWSER_REDIRECT, AUTH_CONFIG, AuthService } from './index';

// pmd-online overrides the redirect hook in its specs and leaves through it in
// its own flows. It used to reach it by a seven-level relative path into this
// lib's source, because the barrel did not export it (audit LIB-02); a barrel
// that drops it again breaks that app, so this pins it.
describe('@singularity/ngx-auth public API', () => {
    afterEach(() => TestBed.resetTestingModule());

    it('exports the browser-redirect hook the service leaves through', () => {
        const redirect = vi.fn<(url: string) => void>();
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(),
                provideHttpClientTesting(),
                provideRouter([]),
                { provide: AUTH_CONFIG, useValue: { apiBaseUrl: '/api' } },
                { provide: AUTH_BROWSER_REDIRECT, useValue: redirect },
            ],
        });

        TestBed.inject(AuthService).signInWithGoogle();

        expect(redirect).toHaveBeenCalledOnce();
        expect(redirect.mock.calls[0][0]).toMatch(/^\/api\/auth\/google\?/);
    });
});
