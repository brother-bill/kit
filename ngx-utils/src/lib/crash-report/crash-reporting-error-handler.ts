import type { EnvironmentProviders } from '@angular/core';
import {
    ErrorHandler,
    Injectable,
    inject,
    makeEnvironmentProviders,
    provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { API_CONTRACTS_MISMATCH_REPORTER, type ApiContractsMismatch } from '../services/api-availability/api-availability.service';
import { CRASH_REPORTING_OPTIONS, CrashReportService } from './crash-report.service';
import type { CrashReportingOptions } from './crash-report.types';

/**
 * Angular's `ErrorHandler`, forwarding to the tracker. It sees what Angular
 * catches itself (a template or effect that throws) and, through
 * `provideBrowserGlobalErrorListeners`, the window's `error` and
 * `unhandledrejection` events: an uncaught throw from a timer or a listener,
 * or a fire-and-forget promise nobody gave a `.catch`.
 *
 * Never throws: an error handler that fails would take the next error with
 * it, and the app keeps running either way.
 */
@Injectable()
export class CrashReportingErrorHandler implements ErrorHandler {
    private readonly crashReports = inject(CrashReportService);

    handleError(error: unknown): void {
        try {
            this.crashReports.captureUnhandled(error);
        } catch (failure) {
            console.error('ERROR', error, failure);
        }
    }
}

/** The `where` tag of a contracts mismatch report. */
export const CONTRACTS_MISMATCH_WHERE = 'api/contracts';

/**
 * Sends the API availability interceptor's contracts mismatch (this build and the API it reached were
 * generated from different specs, audit LIB-36) as a warning, tagged with
 * both hashes. One message, so the dedupe holds it to one report per session
 * on top of the interceptor's own once.
 */
export function contractsMismatchReporter(): (mismatch: ApiContractsMismatch) => void {
    const crashReports = inject(CrashReportService);
    return ({ client, server }) =>
        crashReports.captureDegradation(
            CONTRACTS_MISMATCH_WHERE,
            'The API was built from other contracts than this app',
            { client, server },
        );
}

/**
 * Client crash reporting for an app: the window's global error listeners,
 * the `ErrorHandler` they report to, where reports go, and where the API availability
 * contracts mismatch goes (`contractsMismatchReporter`).
 *
 *     provideCrashReporting({ dsn: environment.sentryDsn, scrub: scrubRequestBodiesAndAmounts })
 *
 * `options` may be a factory, run in the environment injector, for options
 * that need `inject()` (a build version read at the first report, say). An
 * empty `dsn` installs everything but sends nothing: each report is a tagged
 * console line, and the SDK is never fetched.
 */
export function provideCrashReporting(
    options: CrashReportingOptions | (() => CrashReportingOptions),
): EnvironmentProviders {
    return makeEnvironmentProviders([
        provideBrowserGlobalErrorListeners(),
        { provide: ErrorHandler, useClass: CrashReportingErrorHandler },
        { provide: API_CONTRACTS_MISMATCH_REPORTER, useFactory: contractsMismatchReporter },
        typeof options === 'function'
            ? { provide: CRASH_REPORTING_OPTIONS, useFactory: options }
            : { provide: CRASH_REPORTING_OPTIONS, useValue: options },
    ]);
}
