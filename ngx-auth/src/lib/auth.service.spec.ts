import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService as GeneratedAuthService } from '@singularity/contracts/angular';
import { AUTH_CONFIG } from './auth-config.token';
import { AuthService } from './auth.service';

describe('AuthService', () => {
    let service: AuthService;
    let http: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(),
                provideHttpClientTesting(),
                provideRouter([]),
                { provide: AUTH_CONFIG, useValue: { apiBaseUrl: '/api' } },
            ],
        });
        service = TestBed.inject(AuthService);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
        TestBed.resetTestingModule();
        http.verify();
        vi.useRealTimers();
    });

    it('should be created with the real generated service', () => {
        expect(service).toBeTruthy();
        expect(TestBed.inject(GeneratedAuthService)).toBeInstanceOf(GeneratedAuthService);
        http.expectNone(() => true);
    });

    it('clears its refresh timer when the injector is destroyed', async () => {
        vi.useFakeTimers();
        await service.initAuth();
        http.expectOne(request => request.url.endsWith('/auth/current-user')).flush(null);
        expect(vi.getTimerCount()).toBe(1);

        TestBed.resetTestingModule();

        expect(vi.getTimerCount()).toBe(0);
    });
});
