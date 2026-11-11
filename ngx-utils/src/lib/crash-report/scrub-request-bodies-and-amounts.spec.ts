import type { CrashReportEvent } from './crash-report.types';
import {
    REDACTED_AMOUNT,
    REDACTED_BODY,
    redactAmounts,
    scrubRequestBodiesAndAmounts,
} from './scrub-request-bodies-and-amounts';

/**
 * A finance app's crash report carries what broke, never what the user was
 * looking at: no request or response body, and no amount, wherever the SDK
 * put it.
 */
describe('scrubRequestBodiesAndAmounts', () => {
    describe('redactAmounts', () => {
        it.each([
            ['Balance $1,234.56 exceeds limit', `Balance ${REDACTED_AMOUNT} exceeds limit`],
            ['spent -$12 today', `spent ${REDACTED_AMOUNT} today`],
            ['€ 99.95 pending', `${REDACTED_AMOUNT} pending`],
            ['£7', REDACTED_AMOUNT],
            ['12.50 USD charged', `${REDACTED_AMOUNT} charged`],
            ['total 12,345 rows', `total ${REDACTED_AMOUNT} rows`],
            ['amount was 1234.56', `amount was ${REDACTED_AMOUNT}`],
            ['negative -0.99', `negative ${REDACTED_AMOUNT}`],
        ])('redacts %j', (input, expected) => {
            expect(redactAmounts(input)).toBe(expected);
        });

        it.each([
            'Http failure response for /api/financial/sync: 500 Internal Server Error',
            'NG0100: ExpressionChangedAfterItHasBeenCheckedError',
            'Cannot read properties of undefined (reading 0)',
            'Angular 21.2.25 on Chrome 131.0.6778',
            'version 1.10.0 at line 42',
            'retry 3 of 5',
        ])('leaves %j alone', input => {
            expect(redactAmounts(input)).toBe(input);
        });
    });

    it('drops the request body, cookies and query string, and strips the URL and Referer queries', () => {
        const event: CrashReportEvent = {
            request: {
                url: 'https://app.ttbudget.com/transactions?account=chk-1&min=100#row-3',
                method: 'POST',
                data: { amount: 1234.56, memo: 'rent' },
                query_string: 'account=chk-1&min=100',
                cookies: { session: 'secret' },
                headers: {
                    'User-Agent': 'Mozilla/5.0',
                    Referer: 'https://app.ttbudget.com/overview?month=2026-11',
                    Cookie: 'session=secret',
                },
            },
        };
        expect(scrubRequestBodiesAndAmounts(event).request).toEqual({
            url: 'https://app.ttbudget.com/transactions',
            method: 'POST',
            data: REDACTED_BODY,
            headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://app.ttbudget.com/overview' },
        });
    });

    it('redacts amounts in the message, the log entry, every exception value and every breadcrumb', () => {
        const event = scrubRequestBodiesAndAmounts({
            message: 'Budget $500.00 over by $12.34',
            logentry: { message: 'Budget %s over', params: ['$500.00', 3] },
            exception: {
                values: [
                    { type: 'Error', value: 'Transfer of 2,500.00 failed' },
                    { type: 'TypeError', value: 'x is undefined' },
                ],
            },
            breadcrumbs: [{ category: 'ui', message: 'clicked $40.00', data: { balance: 40, label: 'Pay' } }],
        });
        const text = JSON.stringify(event);
        expect(text).not.toMatch(/500|12\.34|2,500|40/);
        expect(event.exception?.values?.[1].value).toBe('x is undefined');
        expect(event.logentry).toEqual({ message: 'Budget %s over', params: [REDACTED_AMOUNT, 3] });
        expect(event.breadcrumbs?.[0].data).toEqual({ balance: REDACTED_AMOUNT, label: 'Pay' });
    });

    it("drops the response body of a thrown HttpErrorResponse (the SDK's __serialized__) and keeps what broke", () => {
        const event = scrubRequestBodiesAndAmounts({
            exception: { values: [{ type: 'Error', value: 'Object captured as exception with keys: error, status' }] },
            extra: {
                __serialized__: {
                    name: 'HttpErrorResponse',
                    status: 422,
                    statusText: 'Unprocessable Entity',
                    url: '/api/financial/transfer?amount=250.00',
                    message: 'Http failure response for /api/financial/transfer: 422 Unprocessable Entity',
                    error: { message: 'Insufficient funds: balance $12.00', available: 12 },
                },
            },
        });
        expect(event.extra).toEqual({
            __serialized__: {
                name: 'HttpErrorResponse',
                status: 422,
                statusText: 'Unprocessable Entity',
                url: '/api/financial/transfer',
                message: 'Http failure response for /api/financial/transfer: 422 Unprocessable Entity',
                error: REDACTED_BODY,
            },
        });
    });

    it('redacts amount-named values in extra however they are written, at any depth', () => {
        const event = scrubRequestBodiesAndAmounts({
            extra: {
                totalSpent: 81234,
                account: { name: 'Checking', currentBalance: '7.1k', limits: [100, 200] },
                count: 7,
                ok: true,
                missing: null,
            },
        });
        expect(event.extra).toEqual({
            totalSpent: REDACTED_AMOUNT,
            account: { name: 'Checking', currentBalance: REDACTED_AMOUNT, limits: [REDACTED_AMOUNT, REDACTED_AMOUNT] },
            count: 7,
            ok: true,
            missing: null,
        });
    });

    it('leaves contexts (browser, OS) and an event with nothing to scrub as they are', () => {
        const event: CrashReportEvent = {
            contexts: { os: { name: 'Mac OS X', version: '10.15' } },
            exception: { values: [{ type: 'TypeError', value: 'boom' }] },
            tags: { where: 'unhandled' },
        };
        expect(scrubRequestBodiesAndAmounts(structuredClone(event))).toEqual(event);
    });
});
