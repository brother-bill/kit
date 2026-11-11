import { Injectable, InjectionToken, inject } from '@angular/core';
import {
    CRASH_REPORTING_DEFAULTS,
    type CrashReportBreadcrumb,
    type CrashReportContext,
    type CrashReportEvent,
    type CrashReportingOptions,
    type CrashReportScrubber,
    type FeedbackAttachment,
    type FeedbackOutcome,
    type FeedbackReport,
} from './crash-report.types';

/** The transport's answer to an upload: a status code on success, `{}` on a network failure. */
interface SentrySendResponse {
    statusCode?: number;
}

/** The SDK client's hook bus, for `afterSendEvent` (SDK ≥ 8). Returns its unsubscribe. */
interface SentryClientLike {
    on?(
        hook: 'afterSendEvent',
        callback: (event: { event_id?: string }, response: SentrySendResponse | undefined) => void,
    ): (() => void) | void;
}

/**
 * The slice of `@sentry/browser` used here: what `sentry-sdk.ts` re-exports.
 * `captureFeedback` and `getClient` are read as optional and checked at send
 * time, so an SDK that cannot report a send's outcome reads `unavailable`
 * rather than a guess.
 */
export interface SentrySdk {
    init(options: SentryInitOptions): unknown;
    addBreadcrumb?(breadcrumb: CrashReportBreadcrumb): void;
    captureException(error: unknown, context?: object): unknown;
    captureMessage(message: string, context?: object): unknown;
    captureFeedback?(
        feedback: { message: string; tags?: Record<string, string> },
        hint?: { attachments?: FeedbackAttachment[] },
    ): string;
    getClient?(): SentryClientLike | undefined;
}

/**
 * Fetches the SDK: the lazy `sentry-sdk.ts` chunk, from the app's own origin.
 * A token so a spec can hand over a fake SDK, or one that never arrives.
 */
export const SENTRY_SDK_LOADER = new InjectionToken<() => Promise<SentrySdk>>('SENTRY_SDK_LOADER', {
    providedIn: 'root',
    factory: () => () => import('./sentry-sdk'),
});

/**
 * How this app reports. `provideCrashReporting` sets it; with none, the
 * service logs to the console and sends nothing (a spec, or an app that has
 * not opted in).
 */
export const CRASH_REPORTING_OPTIONS = new InjectionToken<CrashReportingOptions>('CRASH_REPORTING_OPTIONS', {
    providedIn: 'root',
    factory: () => ({ dsn: '' }),
});

/** The integration shape the SDK hands `integrations`; only the name is read. */
interface SentryIntegration {
    name: string;
}

/** The `Sentry.init` options sent: errors, nothing else. */
export interface SentryInitOptions {
    dsn: string;
    tunnel?: string;
    release?: string;
    environment: string;
    tracesSampleRate: 0;
    replaysSessionSampleRate: 0;
    replaysOnErrorSampleRate: 0;
    sendDefaultPii: false;
    integrations: <T extends SentryIntegration>(defaults: T[]) => T[];
    /** Generic so the SDK's own `ErrorEvent` goes in and comes back out. */
    beforeSend?: <E extends CrashReportEvent>(event: E) => E | null;
}

/**
 * The SDK's own capture paths, dropped so that `CrashReportService` is the
 * ONLY way a report reaches Sentry. `GlobalHandlers` listens on the window's
 * `error` / `unhandledrejection`, which `provideBrowserGlobalErrorListeners`
 * already forwards to `captureUnhandled`; `BrowserApiErrors` wraps
 * `setTimeout` / `requestAnimationFrame` / listener callbacks and reports what
 * they throw before it rethrows to the window. Either one would send every
 * failure twice, and neither honours the dedupe or the per-session bound.
 */
export const SENTRY_DROPPED_INTEGRATIONS: readonly string[] = [
    'GlobalHandlers',
    'BrowserApiErrors',
    // Automatic console/network/DOM breadcrumbs can carry names, URLs and
    // whatever was on screen.
    'Breadcrumbs',
];

/**
 * The options `Sentry.init` is called with: errors only, so every project
 * fits Sentry's free tier next to the others in the org.
 *
 * `tunnel` is what gets a report past an ad blocker: the SDK posts each
 * envelope to that same-origin path instead of `*.ingest.sentry.io`. An empty
 * tunnel sends no key, which means straight to Sentry.
 *
 * Every rate is an explicit 0. The bundled SDK adds tracing and replay only
 * when their integrations are imported, and `sentry-sdk.ts` imports neither;
 * the zeros are kept anyway so that turning either on is an edit to this
 * function, which its spec pins whole. No profiling or logs.
 *
 * `release` is read now (a function is called), and an empty one is sent as
 * none. `scrub`, when given, is `beforeSend`.
 */
export function sentryInitOptions(options: CrashReportingOptions): SentryInitOptions {
    const release = typeof options.release === 'function' ? options.release() : options.release;
    const scrub = options.scrub;
    return {
        dsn: options.dsn,
        ...(options.tunnel ? { tunnel: options.tunnel } : {}),
        ...(release ? { release } : {}),
        environment: options.environment ?? CRASH_REPORTING_DEFAULTS.environment,
        tracesSampleRate: 0,
        replaysSessionSampleRate: 0,
        replaysOnErrorSampleRate: 0,
        sendDefaultPii: false,
        integrations: defaults =>
            defaults.filter(integration => !SENTRY_DROPPED_INTEGRATIONS.includes(integration.name)),
        ...(scrub ? { beforeSend: <E extends CrashReportEvent>(event: E) => scrubSafely(scrub, event) } : {}),
    };
}

/** A scrubber that throws drops the event: it was meant to be rewritten, and was not. */
function scrubSafely<E extends CrashReportEvent>(scrub: CrashReportScrubber, event: E): E | null {
    try {
        // A scrubber rewrites the event it is given and hands it back, so it
        // is still the SDK's event type.
        return scrub(event) as E | null;
    } catch (failure) {
        console.warn('[crash-report] the scrubber failed; the report was dropped', failure);
        return null;
    }
}

/**
 * Sends a failure the user cannot see to the error tracker, or, in a build
 * with none configured (dev, e2e, a spec), to the console with the same tags.
 *
 * The SDK is `@sentry/browser`, bundled as a lazy chunk (`sentry-sdk.ts`) and
 * fetched from the app's own origin on the first report, so nothing is
 * fetched on a page load that reports nothing. Reports made while it loads are
 * handed over, in order, once it has. It is initialised with
 * `sentryInitOptions`, errors only, from `CRASH_REPORTING_OPTIONS`
 * (`provideCrashReporting`). The Loader Script this replaced came from
 * js.sentry-cdn.com, which, like *.ingest.sentry.io, is on every common
 * block list.
 *
 * Every report is ALSO logged, so a support session with devtools open sees
 * the same tags the tracker would have. Reports carry the caller's tags
 * (`where`), never a user (`sendDefaultPii: false`).
 *
 * A user's own report (`captureFeedback`) goes the same way, as Sentry User
 * Feedback on the same project: its own quota category, and it shares a
 * release with the errors around it.
 *
 * An app with more to say subclasses it (pmd-online: the save database
 * closing under the tab) and provides its class for this one
 * (`{ provide: CrashReportService, useExisting: … }`), so the
 * `ErrorHandler` reports through the same instance.
 */
@Injectable({ providedIn: 'root' })
export class CrashReportService {
    protected readonly options = inject(CRASH_REPORTING_OPTIONS);
    private readonly loadSdk = inject(SENTRY_SDK_LOADER);
    /** The SDK on its way, or arrived. Null before the first report, and after a failed load. */
    private sdk: Promise<SentrySdk> | null = null;
    /** The SDK once loaded and initialised, so a report then goes out synchronously. */
    private loaded: SentrySdk | null = null;
    private readonly breadcrumbs: CrashReportBreadcrumb[] = [];
    /** `where|message` of every failure already sent by the deduplicated paths. */
    private readonly sent = new Set<string>();

    /**
     * Whether reports leave the device: a DSN, and a page served from one of
     * `onlyOnHosts` when that is set. Read on each report, not once.
     */
    private get sending(): boolean {
        if (!this.options.dsn) return false;
        const hosts = this.options.onlyOnHosts;
        // No `location` on a server render: nothing is sent from there.
        return !hosts || (typeof location !== 'undefined' && hosts.includes(location.hostname));
    }

    private get maxDistinctPerSession(): number {
        return this.options.maxDistinctPerSession ?? CRASH_REPORTING_DEFAULTS.maxDistinctPerSession;
    }

    /**
     * Holds a breadcrumb for the next report (the newest
     * `maxBreadcrumbs`). Recording one never fetches the SDK; once it is
     * loaded, the breadcrumb goes straight to it. The caller decides what is
     * safe to record: nothing here filters `data`.
     */
    addBreadcrumb(crumb: CrashReportBreadcrumb): void {
        this.breadcrumbs.push(crumb);
        const cap = this.options.maxBreadcrumbs ?? CRASH_REPORTING_DEFAULTS.maxBreadcrumbs;
        while (this.breadcrumbs.length > cap) this.breadcrumbs.shift();
        if (this.loaded) this.replayBreadcrumbs(this.loaded);
    }

    private replayBreadcrumbs(sentry: SentrySdk): void {
        if (!sentry.addBreadcrumb) return;
        for (const crumb of this.breadcrumbs.splice(0)) sentry.addBreadcrumb(crumb);
    }

    captureException(error: unknown, context: CrashReportContext): void {
        console.error('[crash-report]', context.tags, error);
        this.withSentry(sentry => sentry.captureException(error, context));
    }

    captureMessage(message: string, context: CrashReportContext): void {
        const log = context.level === 'warning' ? console.warn : context.level === 'info' ? console.info : console.error;
        log('[crash-report]', message, context.tags);
        this.withSentry(sentry => sentry.captureMessage(message, context));
    }

    /**
     * A user's own report, as Sentry User Feedback on the same project: the
     * message, searchable tags and the attachments, with no name and no
     * email. Not deduplicated or capped like the error paths: the user
     * pressed Send.
     *
     * Resolves how it ended (`FeedbackOutcome`). `sent` means the upload was
     * answered with a 2xx, read off the client's `afterSendEvent` for this
     * event's id; handing the event to the SDK is not enough to say so. With
     * no tracker configured the report is logged to the console instead and
     * nothing is fetched.
     */
    captureFeedback(report: FeedbackReport): Promise<FeedbackOutcome> {
        console.info('[crash-report] feedback', report.tags, report.message, {
            attachments: report.attachments.map(file => file.filename),
        });
        if (!this.sending) return Promise.resolve('unavailable');
        return new Promise(resolve => {
            let unsubscribe: (() => void) | void = undefined;
            let settled = false;
            let timer: ReturnType<typeof setTimeout> | undefined = undefined;
            const finish = (outcome: FeedbackOutcome) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                unsubscribe?.();
                resolve(outcome);
            };
            timer = setTimeout(
                () => finish('blocked'),
                this.options.feedbackTimeoutMs ?? CRASH_REPORTING_DEFAULTS.feedbackTimeoutMs,
            );
            const sendFeedback = (sentry: SentrySdk) => {
                // Given up on already: an SDK that turns up after the user
                // was told "not sent" must not send it after all.
                if (settled) return;
                const client = sentry.getClient?.();
                if (typeof sentry.captureFeedback !== 'function' || typeof client?.on !== 'function') {
                    finish('unavailable');
                    return;
                }
                const ours: { eventId?: string } = {};
                // Subscribed before the capture; the upload answers
                // asynchronously, so the id is known by the time it does.
                // A send the SDK's own rate limiter holds back (after a 429)
                // is answered `{}` without a request, and reads blocked.
                unsubscribe = client.on('afterSendEvent', (event, response) => {
                    if (ours.eventId === undefined || event.event_id !== ours.eventId) return;
                    const status = response?.statusCode;
                    finish(status !== undefined && status >= 200 && status < 300 ? 'sent' : 'blocked');
                });
                ours.eventId = sentry.captureFeedback(
                    { message: report.message, tags: report.tags },
                    { attachments: report.attachments },
                );
            };
            this.withSentry(sendFeedback, () => finish('blocked'));
        });
    }

    /**
     * A `.catch` handler for a promise nobody awaits (a background save, say),
     * so a rejection is reported instead of vanishing, and the caller carries
     * on (nothing is rethrown).
     *
     *     void this.save().catch(this.crashReports.reportRejection('budget/save'));
     *
     * `where` becomes the `where` tag and the fingerprint, so every failure of
     * one write groups together whatever its message. Deduplicated like
     * `captureUnhandled`: a write that fails every time is sent once.
     */
    reportRejection(where: string): (error: unknown) => void {
        return error => this.captureDeduplicated(error, where, ['rejection', where]);
    }

    /**
     * What reached the window unhandled (an uncaught throw or a rejected
     * promise nobody caught) or what Angular caught itself (a template or an
     * effect that threw), via `CrashReportingErrorHandler`. Sent once per
     * distinct message: the same throw from every frame is one report.
     */
    captureUnhandled(error: unknown): void {
        this.captureDeduplicated(error, 'unhandled');
    }

    /**
     * Something failed and the app coped, worth knowing about but not an
     * error. Sent at `warning` level under the same dedupe and per-session
     * bound as `captureUnhandled`: `message` is the identity, so the same
     * degradation is one report. `level: 'info'` is for an OUTCOME rather
     * than a degradation, under the same rules.
     */
    captureDegradation(
        where: string,
        message: string,
        tags: Record<string, string> = {},
        level: 'warning' | 'info' = 'warning',
    ): void {
        const key = `${where}|${message}`;
        if (this.sent.has(key) || this.sent.size >= this.maxDistinctPerSession) {
            console.warn('[crash-report] (not re-sent)', { where }, message);
            return;
        }
        this.sent.add(key);
        this.captureMessage(message, {
            tags: { ...tags, where },
            fingerprint: [where, message],
            level,
        });
    }

    /**
     * A subclass's chance to take a failure off the deduplicated paths
     * (`reportRejection`, `captureUnhandled`) before it is sent: return true
     * when it has dealt with it. The default sends everything.
     */
    protected interceptDeduplicated(_error: unknown, _where: string): boolean {
        return false;
    }

    private captureDeduplicated(error: unknown, where: string, fingerprint?: string[]): void {
        if (this.interceptDeduplicated(error, where)) return;
        const key = `${where}|${describeError(error)}`;
        if (this.sent.has(key) || this.sent.size >= this.maxDistinctPerSession) {
            // Already sent, or over the session's bound: devtools still sees it.
            console.error('[crash-report] (not re-sent)', { where }, error);
            return;
        }
        this.sent.add(key);
        this.captureException(error, { tags: { where }, ...(fingerprint ? { fingerprint } : {}) });
    }

    /**
     * Runs `send` with the SDK: at once when it is loaded, otherwise once the
     * chunk has arrived and `init` has run, in the order the reports were
     * made. A chunk that cannot be fetched (offline, or a deploy since this
     * page loaded removed it) drops the reports it was holding (the console
     * already has them) and tells a caller waiting on the send (feedback)
     * through `blocked`. The next report tries the fetch again.
     */
    private withSentry(send: (sentry: SentrySdk) => void, blocked?: () => void): void {
        if (!this.sending) return;
        if (this.loaded) {
            this.replayBreadcrumbs(this.loaded);
            send(this.loaded);
            return;
        }
        this.sdk ??= this.initSdk();
        this.sdk.then(
            sentry => {
                this.replayBreadcrumbs(sentry);
                send(sentry);
            },
            () => blocked?.(),
        );
    }

    /** Fetches the chunk and initialises it; the release is read now, not at boot. */
    private initSdk(): Promise<SentrySdk> {
        return this.loadSdk()
            .then(sentry => {
                sentry.init(sentryInitOptions(this.options));
                this.loaded = sentry;
                return sentry;
            })
            .catch((error: unknown) => {
                this.sdk = null;
                console.warn('[crash-report] the error tracker could not be loaded', error);
                throw error;
            });
    }
}

/** The identity two reports share when they are the same failure. */
function describeError(error: unknown): string {
    if (error instanceof Error) return `${error.name}: ${error.message}`;
    try {
        return String(error);
    } catch {
        // `Object.create(null)` and friends have no toString at all.
        return typeof error;
    }
}
