import type { CrashReportEvent } from './crash-report.types';

/** What an amount is replaced with, wherever one is found. */
export const REDACTED_AMOUNT = '[amount]';

/** What a dropped body is replaced with, so the report says something was there. */
export const REDACTED_BODY = '[body dropped]';

/**
 * Money as it is written in an error message or a response: a currency sign
 * next to a number (`$1,234.56`, `-€12`, `12.50 USD`), a number with
 * thousands separators (`12,345`), or a number with exactly two decimals
 * (`12.34`, a cents amount). A bare integer (`status 500`, `NG0100`, a line
 * number) is left alone, and so is a dotted version (`1.2.3`).
 */
const AMOUNT =
    /(?:[-+]?[$€£¥₹]\s?[-+]?\d[\d,]*(?:\.\d+)?)|(?:\b\d[\d,]*(?:\.\d+)?\s?(?:USD|EUR|GBP|CAD|AUD)\b)|(?:(?<![\d.])[-+]?\d{1,3}(?:,\d{3})+(?:\.\d+)?(?![\d.]))|(?:(?<![\d.])[-+]?\d+\.\d{2}(?![\d.]))/g;

/** Keys whose number or string value is money, whatever it looks like. */
const AMOUNT_KEY = /amount|balance|price|total|limit|income|spent|budget|cost|payment|salary|credit|debit/i;

/**
 * Keys that hold a request or response body. Under `extra.__serialized__` (how
 * the SDK files a thrown non-Error, Angular's `HttpErrorResponse` among them),
 * `error` is the response body.
 */
const BODY_KEY = /^(body|data|error|payload|request|response|requestBody|responseBody)$/i;

/** Replaces every amount in a string. */
export function redactAmounts(text: string): string {
    return text.replace(AMOUNT, REDACTED_AMOUNT);
}

/**
 * A scrubber for an app with money on screen (tt-budget): no request or
 * response body and no amount leaves the device in a crash report.
 *
 * - `request`: the body (`data`), cookies and query string are dropped, and
 *   the URL and the `Referer` header lose their query and fragment.
 * - The message, each exception's value and each breadcrumb's message have
 *   their amounts replaced (`redactAmounts`).
 * - `extra` (where the SDK files a thrown non-Error such as an
 *   `HttpErrorResponse`): body-shaped keys are dropped, amount-named keys
 *   lose their value, and every other string has its amounts replaced.
 *
 * Contexts (browser, OS, device) are left alone: a version such as
 * `10.15` would read as an amount and say nothing about money.
 */
export function scrubRequestBodiesAndAmounts(event: CrashReportEvent): CrashReportEvent {
    if (event.request) {
        const request = { ...event.request };
        if (request.data !== undefined) request.data = REDACTED_BODY;
        delete request.cookies;
        delete request.query_string;
        if (request.url) request.url = stripQuery(request.url);
        if (request.headers) {
            const headers: Record<string, string> = {};
            for (const [name, value] of Object.entries(request.headers)) {
                if (/^cookie$/i.test(name)) continue;
                headers[name] = /^referer$/i.test(name) ? stripQuery(value) : value;
            }
            request.headers = headers;
        }
        event.request = request;
    }
    if (typeof event.message === 'string') event.message = redactAmounts(event.message);
    if (event.logentry) {
        event.logentry = {
            ...(event.logentry.message !== undefined ? { message: redactAmounts(event.logentry.message) } : {}),
            ...(event.logentry.params ? { params: event.logentry.params.map(param => scrubValue(param, '')) } : {}),
        };
    }
    for (const exception of event.exception?.values ?? []) {
        if (typeof exception.value === 'string') exception.value = redactAmounts(exception.value);
    }
    if (event.breadcrumbs) {
        event.breadcrumbs = event.breadcrumbs.map(crumb => ({
            ...crumb,
            ...(typeof crumb.message === 'string' ? { message: redactAmounts(crumb.message) } : {}),
            ...(crumb.data ? { data: scrubRecord(crumb.data) } : {}),
        }));
    }
    if (event.extra) event.extra = scrubRecord(event.extra);
    return event;
}

function stripQuery(url: string): string {
    return url.replace(/[?#].*$/, '');
}

function scrubRecord(record: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(record)) {
        if (BODY_KEY.test(key)) {
            out[key] = REDACTED_BODY;
            continue;
        }
        out[key] = scrubValue(value, key);
    }
    return out;
}

function scrubValue(value: unknown, key: string, depth = 0): unknown {
    if (value === null || value === undefined || typeof value === 'boolean') return value;
    if (AMOUNT_KEY.test(key) && (typeof value === 'number' || typeof value === 'string')) return REDACTED_AMOUNT;
    if (typeof value === 'string') return key === 'url' ? stripQuery(redactAmounts(value)) : redactAmounts(value);
    if (typeof value === 'number') return value;
    // The SDK has already normalised `extra` to a bounded depth; this bound is
    // only against a cycle handed in directly.
    if (depth > 8) return '[too deep]';
    if (Array.isArray(value)) return value.map(item => scrubValue(item, key, depth + 1));
    if (typeof value === 'object') {
        const out: Record<string, unknown> = {};
        for (const [childKey, child] of Object.entries(value as Record<string, unknown>)) {
            out[childKey] = BODY_KEY.test(childKey) ? REDACTED_BODY : scrubValue(child, childKey, depth + 1);
        }
        return out;
    }
    return '[dropped]';
}
