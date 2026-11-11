import { TestBed } from '@angular/core/testing';
import {
    CRASH_REPORTING_OPTIONS,
    CrashReportService,
    SENTRY_DROPPED_INTEGRATIONS,
    SENTRY_SDK_LOADER,
    sentryInitOptions,
    type SentrySdk,
} from './crash-report.service';
import { CRASH_REPORTING_DEFAULTS, type CrashReportEvent, type CrashReportingOptions } from './crash-report.types';

const DSN = 'https://0123456789abcdef0123456789abcdef@o1.ingest.us.sentry.io/2';
const TUNNEL = '/api/issues';

/** A loader the test settles by hand: what the lazy chunk's `import()` would do. */
function deferredLoader() {
    let resolve!: (sdk: SentrySdk) => void;
    let reject!: (error: unknown) => void;
    const load = vi.fn(
        () =>
            new Promise<SentrySdk>((res, rej) => {
                resolve = res;
                reject = rej;
            }),
    );
    return { load, resolve: (sdk: SentrySdk) => resolve(sdk), reject: (error: unknown) => reject(error) };
}

/** The SDK once its chunk has run: a client whose uploads the test answers. */
function fakeSdk() {
    let afterSend: ((event: { event_id?: string }, response?: { statusCode?: number }) => void) | null = null;
    const unsubscribe = vi.fn();
    const sentry = {
        init: vi.fn(),
        addBreadcrumb: vi.fn(),
        captureException: vi.fn(),
        captureMessage: vi.fn(),
        captureFeedback: vi.fn(() => 'evt-1'),
        getClient: () => ({
            on: (_hook: string, callback: typeof afterSend) => {
                afterSend = callback;
                return unsubscribe;
            },
        }),
    };
    const answer = (eventId: string, response?: { statusCode?: number }) =>
        afterSend?.({ event_id: eventId }, response);
    return { sentry, answer, unsubscribe };
}

/** Settles every promise callback queued so far (the loader's `then`s). */
const flush = () => new Promise<void>(resolve => setTimeout(resolve, 0));

/**
 * Where no tracker is configured (dev, e2e, an app that has not opted in) a
 * report must cost nothing but a console line; where one IS, the bundled SDK
 * chunk is fetched on the first report only, initialised errors-only, with
 * the reports made while it loads handed over.
 */
describe('CrashReportService', () => {
    function withLoader(load: () => Promise<SentrySdk>, options?: CrashReportingOptions): CrashReportService {
        TestBed.configureTestingModule({
            providers: [
                { provide: SENTRY_SDK_LOADER, useValue: load },
                ...(options ? [{ provide: CRASH_REPORTING_OPTIONS, useValue: options }] : []),
            ],
        });
        return TestBed.inject(CrashReportService);
    }

    const configured: CrashReportingOptions = { dsn: DSN, tunnel: TUNNEL };

    afterEach(() => {
        vi.restoreAllMocks();
        TestBed.resetTestingModule();
    });

    describe('the SDK chunk', () => {
        it('is the bundled @sentry/browser from the lazy chunk, with every method used here, and adds no script', async () => {
            // The real loader, not a stub: `import('./sentry-sdk')`. A CDN
            // script tag (what the Loader Script was) would show up in head.
            const scripts = document.querySelectorAll('script').length;
            const sdk = await TestBed.inject(SENTRY_SDK_LOADER)();
            for (const method of [
                'init',
                'addBreadcrumb',
                'captureException',
                'captureMessage',
                'captureFeedback',
                'getClient',
            ] as const) {
                expect(sdk[method], method).toBeTypeOf('function');
            }
            expect(document.querySelectorAll('script').length).toBe(scripts);
        });

        it('with no options provided, logs the tags and fetches nothing', () => {
            const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
            vi.spyOn(console, 'warn').mockImplementation(() => undefined);
            const { load } = deferredLoader();
            const reports = withLoader(load);
            reports.captureException(new Error('boom'), { tags: { 'save_db.code': 'DM4' } });
            reports.captureDegradation('fallback', 'drew the fallback');
            reports.captureUnhandled(new Error('unhandled'));
            reports.addBreadcrumb({ category: 'nav', message: 'x', timestamp: 1 });
            expect(error).toHaveBeenCalledWith('[crash-report]', { 'save_db.code': 'DM4' }, expect.any(Error));
            expect(load).not.toHaveBeenCalled();
        });

        it('with an empty DSN, fetches nothing either', () => {
            vi.spyOn(console, 'error').mockImplementation(() => undefined);
            const { load } = deferredLoader();
            withLoader(load, { dsn: '', tunnel: TUNNEL }).captureUnhandled(new Error('boom'));
            expect(load).not.toHaveBeenCalled();
        });

        it('on a host outside onlyOnHosts (the production bundle served on localhost), fetches nothing', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => undefined);
            vi.spyOn(console, 'info').mockImplementation(() => undefined);
            expect(window.location.hostname).toBe('localhost');
            const { load } = deferredLoader();
            const reports = withLoader(load, { ...configured, onlyOnHosts: ['app.ttbudget.com'] });
            reports.captureUnhandled(new Error('boom'));
            await expect(
                reports.captureFeedback({ message: 'm', tags: {}, attachments: [] }),
            ).resolves.toBe('unavailable');
            expect(load).not.toHaveBeenCalled();
        });

        it('on a host in onlyOnHosts, sends', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => undefined);
            const { sentry } = fakeSdk();
            withLoader(() => Promise.resolve(sentry), { ...configured, onlyOnHosts: ['app.ttbudget.com', 'localhost'] })
                .captureUnhandled(new Error('boom'));
            await flush();
            expect(sentry.captureException).toHaveBeenCalledOnce();
        });

        it('is fetched once, on the first report, inited before any capture, and hands over what was queued in order', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => undefined);
            vi.spyOn(console, 'warn').mockImplementation(() => undefined);
            const { load, resolve } = deferredLoader();
            const reports = withLoader(load, configured);
            const context = { tags: { 'save_db.code': 'DM4' } };
            const failure = new Error('boom');
            reports.captureException(failure, context);
            reports.captureMessage('reset', { ...context, level: 'warning' });
            expect(load).toHaveBeenCalledOnce();

            const { sentry } = fakeSdk();
            const order: string[] = [];
            sentry.init.mockImplementation(() => order.push('init'));
            sentry.captureException.mockImplementation(() => order.push('exception'));
            sentry.captureMessage.mockImplementation(() => order.push('message'));
            resolve(sentry);
            await flush();
            expect(order).toEqual(['init', 'exception', 'message']);
            expect(sentry.captureException).toHaveBeenCalledWith(failure, context);
            expect(sentry.captureMessage).toHaveBeenCalledWith('reset', { ...context, level: 'warning' });

            // Loaded: later reports go straight through (synchronously), and
            // nothing is fetched or inited again.
            reports.captureException(failure, context);
            expect(sentry.captureException).toHaveBeenCalledTimes(2);
            expect(load).toHaveBeenCalledOnce();
            expect(sentry.init).toHaveBeenCalledOnce();
        });

        it('inits with the DSN, the tunnel and errors-only options, under the release read at load', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => undefined);
            let release: string | undefined = undefined;
            const { load, resolve } = deferredLoader();
            const reports = withLoader(load, { ...configured, release: () => release });
            reports.captureException(new Error('boom'), { tags: { where: 'test' } });
            // The version lands while the chunk is on its way.
            release = '2026.11.10+abc1234';
            const { sentry } = fakeSdk();
            resolve(sentry);
            await flush();
            expect(sentry.init).toHaveBeenCalledOnce();
            expect(sentry.init.mock.calls[0]).toEqual([
                expect.objectContaining({
                    dsn: DSN,
                    tunnel: TUNNEL,
                    release: '2026.11.10+abc1234',
                    environment: 'production',
                    tracesSampleRate: 0,
                    sendDefaultPii: false,
                }),
            ]);
        });

        it('a chunk that cannot be fetched drops what it held, and the next report fetches again', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => undefined);
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
            const first = deferredLoader();
            const second = deferredLoader();
            const reports = withLoader(
                () => (first.load.mock.calls.length ? second.load() : first.load()),
                configured,
            );
            reports.captureException(new Error('offline'), { tags: { where: 'a' } });
            first.reject(new TypeError('Failed to fetch dynamically imported module'));
            await flush();
            expect(warn).toHaveBeenCalledWith('[crash-report] the error tracker could not be loaded', expect.any(TypeError));

            reports.captureException(new Error('online again'), { tags: { where: 'b' } });
            expect(second.load).toHaveBeenCalledOnce();
            const { sentry } = fakeSdk();
            second.resolve(sentry);
            await flush();
            expect(sentry.captureException).toHaveBeenCalledOnce();
            expect(sentry.captureException.mock.calls[0][0]).toMatchObject({ message: 'online again' });
        });
    });

    it('holds the newest breadcrumbs without loading, and replays them once, before the delayed capture', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { load, resolve } = deferredLoader();
        const reports = withLoader(load, { ...configured, maxBreadcrumbs: 3 });
        for (let i = 1; i <= 5; i++) reports.addBreadcrumb({ category: 'test', message: `crumb ${i}`, timestamp: i });
        expect(load).not.toHaveBeenCalled();

        reports.captureDegradation('test', 'degraded');
        const { sentry } = fakeSdk();
        const events: string[] = [];
        sentry.addBreadcrumb.mockImplementation((crumb: { message: string }) => events.push(crumb.message));
        sentry.captureMessage.mockImplementation(() => events.push('capture'));
        resolve(sentry);
        await flush();
        expect(events).toEqual(['crumb 3', 'crumb 4', 'crumb 5', 'capture']);

        // Once loaded, a breadcrumb goes straight to the SDK, and none is replayed twice.
        reports.addBreadcrumb({ category: 'test', message: 'crumb 6', timestamp: 6 });
        reports.captureDegradation('test', 'degraded again');
        expect(events).toEqual(['crumb 3', 'crumb 4', 'crumb 5', 'capture', 'crumb 6', 'capture']);
    });

    describe('captureFeedback', () => {
        const report = {
            message: 'It froze',
            tags: { build: 'dev' },
            attachments: [{ filename: 'log.json', data: '[]', contentType: 'application/json' }],
        };

        beforeEach(() => {
            vi.spyOn(console, 'info').mockImplementation(() => undefined);
            vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        });

        it('with no tracker configured, logs the report, fetches nothing and is unavailable, never sent', async () => {
            const info = vi.mocked(console.info);
            const { load } = deferredLoader();
            await expect(withLoader(load).captureFeedback(report)).resolves.toBe('unavailable');
            expect(load).not.toHaveBeenCalled();
            expect(info).toHaveBeenCalledWith('[crash-report] feedback', report.tags, report.message, {
                attachments: ['log.json'],
            });
        });

        it('sends the message with the attachments, no name and no email, and is sent only on a 2xx for its own event', async () => {
            const { load, resolve } = deferredLoader();
            const outcome = withLoader(load, configured).captureFeedback(report);
            const { sentry, answer, unsubscribe } = fakeSdk();
            resolve(sentry);
            await flush();

            expect(sentry.captureFeedback).toHaveBeenCalledOnce();
            expect(sentry.captureFeedback).toHaveBeenCalledWith(
                { message: report.message, tags: report.tags },
                { attachments: report.attachments },
            );
            const [feedback] = sentry.captureFeedback.mock.calls[0] as unknown as [object];
            expect(feedback).not.toHaveProperty('name');
            expect(feedback).not.toHaveProperty('email');

            // Somebody else's upload is not ours.
            answer('evt-other', { statusCode: 200 });
            answer('evt-1', { statusCode: 200 });
            await expect(outcome).resolves.toBe('sent');
            expect(unsubscribe).toHaveBeenCalled();
        });

        it.each([
            [{ statusCode: 200 }, 'sent'],
            [{ statusCode: 202 }, 'sent'],
            [{ statusCode: 400 }, 'blocked'],
            [{ statusCode: 413 }, 'blocked'],
            [{ statusCode: 429 }, 'blocked'],
            [{ statusCode: 502 }, 'blocked'],
            [{}, 'blocked'],
            [undefined, 'blocked'],
        ] as const)('an upload answered %j is %s', async (response, expected) => {
            const { sentry, answer } = fakeSdk();
            const reports = withLoader(() => Promise.resolve(sentry), configured);
            const outcome = reports.captureFeedback(report);
            await flush();
            answer('evt-1', response);
            await expect(outcome).resolves.toBe(expected);
        });

        it('an SDK without captureFeedback is unavailable, and nothing is sent in its place', async () => {
            const { sentry } = fakeSdk();
            const old = { ...sentry, captureFeedback: undefined };
            await expect(withLoader(() => Promise.resolve(old), configured).captureFeedback(report)).resolves.toBe(
                'unavailable',
            );
            expect(sentry.captureMessage).not.toHaveBeenCalled();
            expect(sentry.captureException).not.toHaveBeenCalled();
        });

        it('a chunk that cannot be fetched is blocked', async () => {
            const { load, reject } = deferredLoader();
            const outcome = withLoader(load, configured).captureFeedback(report);
            reject(new TypeError('Failed to fetch dynamically imported module'));
            await expect(outcome).resolves.toBe('blocked');
        });

        it('a chunk that never arrives ends at the configured bound as blocked, and a late one sends nothing', async () => {
            vi.useFakeTimers();
            try {
                const { load, resolve } = deferredLoader();
                const outcome = withLoader(load, { ...configured, feedbackTimeoutMs: 5_000 }).captureFeedback(report);
                vi.advanceTimersByTime(4_999);
                let settled = false;
                void outcome.then(() => (settled = true));
                await Promise.resolve();
                expect(settled).toBe(false);
                vi.advanceTimersByTime(1);
                await expect(outcome).resolves.toBe('blocked');
                const { sentry } = fakeSdk();
                resolve(sentry);
                await vi.runAllTimersAsync();
                expect(sentry.captureFeedback).not.toHaveBeenCalled();
            } finally {
                vi.useRealTimers();
            }
        });

        it('an upload that is never answered ends at the default bound as blocked', async () => {
            vi.useFakeTimers();
            try {
                const { sentry } = fakeSdk();
                const outcome = withLoader(() => Promise.resolve(sentry), configured).captureFeedback(report);
                await vi.advanceTimersByTimeAsync(CRASH_REPORTING_DEFAULTS.feedbackTimeoutMs);
                await expect(outcome).resolves.toBe('blocked');
                expect(sentry.captureFeedback).toHaveBeenCalledOnce();
            } finally {
                vi.useRealTimers();
            }
        });
    });

    describe('sentryInitOptions', () => {
        it('is errors only, through the tunnel: every sampled feature is an explicit 0', () => {
            const { integrations, ...options } = sentryInitOptions({ ...configured, release: '2026.09.29+abc1234' });
            // The whole object, so a key added later (a profiler, logs, a user)
            // is a decision this spec makes someone take.
            expect(options).toEqual({
                dsn: DSN,
                tunnel: TUNNEL,
                release: '2026.09.29+abc1234',
                environment: 'production',
                tracesSampleRate: 0,
                replaysSessionSampleRate: 0,
                replaysOnErrorSampleRate: 0,
                sendDefaultPii: false,
            });
            expect(integrations).toBeTypeOf('function');
        });

        it('sends no release when there is none, or the function has none yet', () => {
            expect(sentryInitOptions(configured)).not.toHaveProperty('release');
            expect(sentryInitOptions({ ...configured, release: '' })).not.toHaveProperty('release');
            expect(sentryInitOptions({ ...configured, release: () => undefined })).not.toHaveProperty('release');
        });

        it('sends no tunnel key when none is configured (straight to Sentry)', () => {
            expect(sentryInitOptions({ dsn: DSN, tunnel: '' })).not.toHaveProperty('tunnel');
            expect(sentryInitOptions({ dsn: DSN })).not.toHaveProperty('tunnel');
        });

        it('sends the environment it is given', () => {
            expect(sentryInitOptions({ ...configured, environment: 'client-time' }).environment).toBe('client-time');
        });

        it("drops the SDK's own capture paths, so the dedupe and session cap are the only gate", () => {
            const defaults = ['InboundFilters', 'GlobalHandlers', 'BrowserApiErrors', 'Breadcrumbs', 'Dedupe'].map(
                name => ({ name }),
            );
            expect(SENTRY_DROPPED_INTEGRATIONS).toEqual(['GlobalHandlers', 'BrowserApiErrors', 'Breadcrumbs']);
            expect(
                sentryInitOptions(configured)
                    .integrations(defaults)
                    .map(i => i.name),
            ).toEqual(['InboundFilters', 'Dedupe']);
        });

        it('has no beforeSend without a scrubber, and runs the scrubber as beforeSend with one', () => {
            expect(sentryInitOptions(configured)).not.toHaveProperty('beforeSend');
            const scrub = vi.fn((event: CrashReportEvent) => ({ ...event, message: 'scrubbed' }));
            const { beforeSend } = sentryInitOptions({ ...configured, scrub });
            expect(beforeSend?.({ message: 'raw' })).toEqual({ message: 'scrubbed' });
            expect(scrub).toHaveBeenCalledWith({ message: 'raw' });
        });

        it('drops an event whose scrubber throws, rather than sending it unscrubbed', () => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
            const { beforeSend } = sentryInitOptions({
                ...configured,
                scrub: () => {
                    throw new Error('scrubber bug');
                },
            });
            expect(beforeSend?.({ message: '$12.34' })).toBeNull();
            expect(warn).toHaveBeenCalled();
        });

        it('hands the scrubber to the SDK it initialises', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => undefined);
            const scrub = vi.fn((event: CrashReportEvent) => event);
            const { sentry } = fakeSdk();
            withLoader(() => Promise.resolve(sentry), { ...configured, scrub }).captureUnhandled(new Error('x'));
            await flush();
            const [options] = sentry.init.mock.calls[0] as unknown as [{ beforeSend: (e: CrashReportEvent) => unknown }];
            options.beforeSend({ message: 'm' });
            expect(scrub).toHaveBeenCalledWith({ message: 'm' });
        });
    });

    describe('the deduplicated paths', () => {
        it('sends a rejected write once, tagged with where it came from, and never rethrows', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => undefined);
            const reports = TestBed.inject(CrashReportService);
            const capture = vi.spyOn(reports, 'captureException');
            const failure = new Error('write refused');

            // The handler swallows: both chains settle as resolved.
            await Promise.reject(failure).catch(reports.reportRejection('budget/save'));
            await Promise.reject(new Error('write refused')).catch(reports.reportRejection('budget/save'));

            expect(capture).toHaveBeenCalledOnce();
            expect(capture).toHaveBeenCalledWith(failure, {
                tags: { where: 'budget/save' },
                fingerprint: ['rejection', 'budget/save'],
            });
        });

        it('treats the same message from a different write, or a different message, as new', () => {
            vi.spyOn(console, 'error').mockImplementation(() => undefined);
            const reports = TestBed.inject(CrashReportService);
            const capture = vi.spyOn(reports, 'captureException');
            reports.reportRejection('a')(new Error('refused'));
            reports.reportRejection('b')(new Error('refused'));
            reports.captureUnhandled(new Error('refused'));
            reports.captureUnhandled(new TypeError('refused'));
            reports.captureUnhandled('a thrown string');
            reports.captureUnhandled(Object.create(null));
            expect(capture).toHaveBeenCalledTimes(6);
        });

        it.each([
            ['the default', undefined, CRASH_REPORTING_DEFAULTS.maxDistinctPerSession],
            ['a configured', 3, 3],
        ])('stops sending after %s session bound, and still logs what it holds back', (_label, bound, expected) => {
            const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
            const reports = withLoader(deferredLoader().load, {
                dsn: '',
                ...(bound !== undefined ? { maxDistinctPerSession: bound } : {}),
            });
            const capture = vi.spyOn(reports, 'captureException');
            for (let i = 0; i <= expected; i++) reports.captureUnhandled(new Error(`frame ${i}`));
            expect(capture).toHaveBeenCalledTimes(expected);
            expect(error).toHaveBeenLastCalledWith(
                '[crash-report] (not re-sent)',
                { where: 'unhandled' },
                expect.objectContaining({ message: `frame ${expected}` }),
            );
        });

        it('sends a degradation once, as a warning, with its tags — never as an exception', () => {
            vi.spyOn(console, 'warn').mockImplementation(() => undefined);
            const reports = TestBed.inject(CrashReportService);
            const exception = vi.spyOn(reports, 'captureException');
            const message = vi.spyOn(reports, 'captureMessage');
            const tags = { reason: 'no-manager' };

            reports.captureDegradation('fallback', 'drew the fallback', tags);
            reports.captureDegradation('fallback', 'drew the fallback', tags);

            expect(exception).not.toHaveBeenCalled();
            expect(message).toHaveBeenCalledOnce();
            expect(message).toHaveBeenCalledWith('drew the fallback', {
                tags: { ...tags, where: 'fallback' },
                fingerprint: ['fallback', 'drew the fallback'],
                level: 'warning',
            });
        });

        it('sends an outcome at info level under the same dedupe', () => {
            const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
            vi.spyOn(console, 'warn').mockImplementation(() => undefined);
            const reports = TestBed.inject(CrashReportService);
            const message = vi.spyOn(reports, 'captureMessage');

            reports.captureDegradation('sync', 'Sync finished', { took: '<1s' }, 'info');
            reports.captureDegradation('sync', 'Sync finished', { took: '>30s' }, 'info');

            expect(message).toHaveBeenCalledOnce();
            expect(message).toHaveBeenCalledWith('Sync finished', {
                tags: { took: '<1s', where: 'sync' },
                fingerprint: ['sync', 'Sync finished'],
                level: 'info',
            });
            expect(info).toHaveBeenCalledWith('[crash-report]', 'Sync finished', expect.anything());
        });
    });
});
