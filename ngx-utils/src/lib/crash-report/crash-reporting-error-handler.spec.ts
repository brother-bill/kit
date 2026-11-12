import { ErrorHandler, Injectable, InjectionToken, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CRASH_REPORTING_OPTIONS, CrashReportService, SENTRY_SDK_LOADER } from './crash-report.service';
import { API_CONTRACTS_MISMATCH_REPORTER } from '../services/api-availability/api-availability.service';
import {
    CONTRACTS_MISMATCH_WHERE,
    CrashReportingErrorHandler,
    provideCrashReporting,
} from './crash-reporting-error-handler';

/**
 * What reaches the window unhandled goes to the tracker: Angular's
 * `provideBrowserGlobalErrorListeners` hands `unhandledrejection` and `error`
 * to the `ErrorHandler`, and ours forwards to `CrashReportService`.
 *
 * The events are synthetic on purpose: a real rejected promise left
 * uncaught here would be an unhandled rejection in the spec process, which
 * vitest fails the run on; the listener under test is the window's, not
 * Node's.
 */
describe('provideCrashReporting', () => {
    function setUp(providers: unknown[] = [provideCrashReporting({ dsn: '' })]) {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        // TestBed's default rethrows whatever reaches the ErrorHandler out of
        // the listener, which is the production behaviour this spec is FOR.
        TestBed.configureTestingModule({
            providers: providers as never[],
            rethrowApplicationErrors: false,
        });
        const reports = TestBed.inject(CrashReportService);
        const capture = vi.spyOn(reports, 'captureException');
        return { reports, capture };
    }

    function rejection(reason: unknown): Event {
        return Object.assign(new Event('unhandledrejection', { cancelable: true }), { reason });
    }

    afterEach(() => {
        vi.restoreAllMocks();
        TestBed.resetTestingModule();
    });

    it('installs the reporting ErrorHandler', () => {
        setUp();
        expect(TestBed.inject(ErrorHandler)).toBeInstanceOf(CrashReportingErrorHandler);
    });

    it('reports an unhandled rejection once, however often it repeats', () => {
        const { capture } = setUp();
        const failure = new Error('save refused');
        const first = rejection(failure);
        window.dispatchEvent(first);
        window.dispatchEvent(rejection(new Error('save refused')));

        expect(capture).toHaveBeenCalledOnce();
        expect(capture).toHaveBeenCalledWith(failure, { tags: { where: 'unhandled' } });
        // Handled now: the browser's own "Uncaught (in promise)" is replaced
        // by the report's console line.
        expect(first.defaultPrevented).toBe(true);
    });

    it('reports an uncaught throw', () => {
        const { capture } = setUp();
        const failure = new TypeError('Cannot read properties of undefined');
        window.dispatchEvent(new ErrorEvent('error', { error: failure, cancelable: true }));
        expect(capture).toHaveBeenCalledWith(failure, { tags: { where: 'unhandled' } });
    });

    it('reports what Angular hands its ErrorHandler (a template that threw)', () => {
        const { capture } = setUp();
        const failure = new Error('NG0100');
        TestBed.inject(ErrorHandler).handleError(failure);
        expect(capture).toHaveBeenCalledWith(failure, { tags: { where: 'unhandled' } });
    });

    it('never throws out of the handler, even when reporting fails', () => {
        const { reports } = setUp();
        vi.spyOn(reports, 'captureUnhandled').mockImplementation(() => {
            throw new Error('tracker broke');
        });
        expect(() => TestBed.inject(ErrorHandler).handleError(new Error('x'))).not.toThrow();
    });

    it('stops listening when the app is destroyed', () => {
        const { capture } = setUp();
        TestBed.resetTestingModule();
        window.dispatchEvent(rejection(new Error('after teardown')));
        expect(capture).not.toHaveBeenCalled();
    });

    it('sends a contracts mismatch as one warning per session, tagged with both hashes', () => {
        const { reports } = setUp();
        const degrade = vi.spyOn(reports, 'captureMessage');
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const report = TestBed.inject(API_CONTRACTS_MISMATCH_REPORTER);
        report({ client: 'aaaaaaaaaaaaaaaa', server: 'bbbbbbbbbbbbbbbb' });
        report({ client: 'aaaaaaaaaaaaaaaa', server: 'cccccccccccccccc' });
        expect(degrade).toHaveBeenCalledTimes(1);
        expect(degrade).toHaveBeenCalledWith('The API was built from other contracts than this app', {
            tags: { client: 'aaaaaaaaaaaaaaaa', server: 'bbbbbbbbbbbbbbbb', where: CONTRACTS_MISMATCH_WHERE },
            fingerprint: [CONTRACTS_MISMATCH_WHERE, 'The API was built from other contracts than this app'],
            level: 'warning',
        });
    });

    it('provides the options it is given, or the ones its factory builds in the injector', () => {
        setUp([provideCrashReporting({ dsn: 'https://k@o1.ingest.us.sentry.io/2', tunnel: '/t' })]);
        expect(TestBed.inject(CRASH_REPORTING_OPTIONS)).toEqual({ dsn: 'https://k@o1.ingest.us.sentry.io/2', tunnel: '/t' });
        TestBed.resetTestingModule();

        const BUILD = new InjectionToken<string>('BUILD');
        setUp([
            { provide: BUILD, useValue: 'build-from-di' },
            provideCrashReporting(() => ({ dsn: '', release: inject(BUILD) })),
        ]);
        expect(TestBed.inject(CRASH_REPORTING_OPTIONS).release).toBe('build-from-di');
    });

    it('with a DSN, sends an unhandled failure through the SDK', async () => {
        const sentry = { init: vi.fn(), captureException: vi.fn(), captureMessage: vi.fn() };
        setUp([
            provideCrashReporting({ dsn: 'https://k@o1.ingest.us.sentry.io/2' }),
            { provide: SENTRY_SDK_LOADER, useValue: () => Promise.resolve(sentry) },
        ]);
        const failure = new Error('in production');
        window.dispatchEvent(rejection(failure));
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(sentry.init).toHaveBeenCalledOnce();
        expect(sentry.captureException).toHaveBeenCalledWith(failure, { tags: { where: 'unhandled' } });
    });

    describe('an app subclass, provided for the shared service', () => {
        @Injectable({ providedIn: 'root' })
        class AppCrashReportService extends CrashReportService {
            readonly intercepted: unknown[] = [];
            protected override interceptDeduplicated(error: unknown): boolean {
                if (error instanceof Error && error.name === 'DatabaseClosedError') {
                    this.intercepted.push(error);
                    return true;
                }
                return false;
            }
        }

        it('is what the ErrorHandler reports through, and can take a failure off the deduplicated paths', () => {
            const { capture } = setUp([
                provideCrashReporting({ dsn: '' }),
                { provide: CrashReportService, useExisting: AppCrashReportService },
            ]);
            const app = TestBed.inject(AppCrashReportService);
            expect(TestBed.inject(CrashReportService)).toBe(app);

            const closed = Object.assign(new Error('closed'), { name: 'DatabaseClosedError' });
            window.dispatchEvent(rejection(closed));
            app.reportRejection('save')(closed);
            expect(app.intercepted).toEqual([closed, closed]);
            expect(capture).not.toHaveBeenCalled();

            const other = new Error('other');
            window.dispatchEvent(rejection(other));
            expect(capture).toHaveBeenCalledWith(other, { tags: { where: 'unhandled' } });
        });
    });
});
