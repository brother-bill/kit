import { InjectionToken } from '@angular/core';

/**
 * What an app's analytics contract tells `PosthogService`. The values belong
 * to the app (tahatime's come from its API's analytics events, shared with
 * the server), so this library carries none of its own: it is published, and
 * the contract is not.
 */
export interface AnalyticsContract {
    /** The only query keys that survive URL sanitising. */
    readonly attributionParams: readonly string[];
    /** The analytics identity of a signed-in user, the same one the server uses. */
    distinctId(userId: number): string;
}

/** Provided by every app that injects `PosthogService`; it has no default. */
export const ANALYTICS_CONTRACT = new InjectionToken<AnalyticsContract>('ANALYTICS_CONTRACT');
