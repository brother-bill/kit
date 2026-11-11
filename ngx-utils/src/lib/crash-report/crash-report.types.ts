/** What a report is filed under: searchable tags plus free-form context. */
export interface CrashReportContext {
    /** Short, searchable facts (`save_db.code: DM4`). Values are strings. */
    tags: Record<string, string>;
    /** Anything else worth having next to it, not searched on. */
    extra?: Record<string, unknown>;
    /** Groups reports that are the same failure, whatever their message says. */
    fingerprint?: string[];
    level?: 'error' | 'warning' | 'info';
}

/**
 * A breadcrumb the app records itself (the SDK's automatic ones are off:
 * `SENTRY_DROPPED_INTEGRATIONS`). Kept in a bounded buffer until the SDK is
 * loaded, so recording one never fetches it.
 */
export interface CrashReportBreadcrumb {
    category: string;
    message: string;
    /** Seconds since the epoch, as Sentry reads it. */
    timestamp: number;
    data?: Record<string, string | number | boolean>;
}

/** A file a feedback report carries (the SDK's `Attachment`, as far as it is used). */
export interface FeedbackAttachment {
    filename: string;
    data: string;
    contentType: string;
}

/** A user's report, as `captureFeedback` takes it. No name, no email: ever. */
export interface FeedbackReport {
    message: string;
    tags: Record<string, string>;
    attachments: FeedbackAttachment[];
}

/**
 * How a feedback send ended, as far as this device can know it:
 *  - `sent`: the upload was answered with a 2xx (through a tunnel, that is
 *    Sentry's own answer, passed back);
 *  - `blocked`: the SDK chunk never loaded (offline, or a deploy removed it),
 *    or the upload failed or was refused (a 413, a 429, a 5xx), or no answer
 *    came within `CrashReportingOptions.feedbackTimeoutMs`;
 *  - `unavailable`: this build has no tracker (dev, e2e), or the SDK it
 *    loaded cannot send feedback.
 * Only `sent` may be told to the user as sent.
 */
export type FeedbackOutcome = 'sent' | 'blocked' | 'unavailable';

/**
 * The parts of a Sentry event a scrubber reads or rewrites (the SDK's
 * `ErrorEvent`, structurally, as far as it is used here). Anything else the
 * SDK attaches passes through untouched.
 */
export interface CrashReportEvent {
    message?: string;
    logentry?: { message?: string; params?: unknown[] };
    exception?: { values?: { type?: string; value?: string }[] };
    request?: {
        url?: string;
        method?: string;
        data?: unknown;
        query_string?: unknown;
        cookies?: unknown;
        headers?: Record<string, string>;
    };
    breadcrumbs?: { message?: string; category?: string; data?: Record<string, unknown> }[];
    extra?: Record<string, unknown>;
    /** Browser, OS, device: read, never rewritten, by the scrubbers here. */
    contexts?: Record<string, unknown>;
    tags?: Record<string, unknown>;
}

/**
 * Rewrites an event before it leaves the device (Sentry's `beforeSend`).
 * Returns the event to send, or null to drop it.
 */
export type CrashReportScrubber = (event: CrashReportEvent) => CrashReportEvent | null;

/** How an app reports: `provideCrashReporting(options)`. */
export interface CrashReportingOptions {
    /**
     * The Sentry project's public DSN (public by design). Empty = console
     * only: nothing is fetched and nothing leaves the device. Dev and e2e
     * builds must keep it empty.
     */
    dsn: string;
    /**
     * A same-origin path the SDK posts envelopes to instead of
     * `*.ingest.sentry.io`, which every common ad-block list blocks; the
     * server behind it forwards to the one project the DSN names. Empty or
     * absent = straight to Sentry.
     */
    tunnel?: string;
    /**
     * The build, so issues group per release. A function is read when the SDK
     * is initialised (the first report), not at boot, so a version fetched at
     * boot has had time to land. Undefined or empty = no release sent.
     */
    release?: string | (() => string | undefined);
    /**
     * The hostnames reports may be sent from (`location.hostname`, exact).
     * Anywhere else (`ng serve`, an e2e suite serving the production bundle
     * on localhost, a preview host) is console only, as if `dsn` were empty.
     * Absent = no restriction.
     */
    onlyOnHosts?: readonly string[];
    /** Sentry's `environment`. Default `production`. */
    environment?: string;
    /** Runs on every event before it is sent (Sentry's `beforeSend`). */
    scrub?: CrashReportScrubber;
    /** Distinct failures sent per page load by the deduplicated paths. Default 20. */
    maxDistinctPerSession?: number;
    /** Breadcrumbs held for the next report. Default 64. */
    maxBreadcrumbs?: number;
    /** How long a feedback send may take before it reads `blocked`. Default 20 s. */
    feedbackTimeoutMs?: number;
}

export const CRASH_REPORTING_DEFAULTS = {
    environment: 'production',
    maxDistinctPerSession: 20,
    maxBreadcrumbs: 64,
    feedbackTimeoutMs: 20_000,
} as const;
