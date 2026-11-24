import type { Router } from '@angular/router';
import { AuthFlowResult as AuthFlowResults } from '@singularity/auth-contract';
import type { AuthFlowResult } from '@singularity/auth-contract';

/** The query parameter a browser-redirect auth flow returns its result in. */
export const AUTH_FLOW_PARAM = 'auth';

// The contract's enum, in spec order. Its zod schemas are in the bundle
// already: the session's requests are built from the same package's routes.
const RESULTS: ReadonlySet<string> = new Set(AuthFlowResults.options);

/**
 * Reads the `?auth=<AuthFlowResult>` a browser-redirect flow (sign-in,
 * link) returned with, and removes it from the address bar with `replaceUrl`
 * so that a reload or Back does not report the result again.
 *
 * Returns null when the parameter is missing, and also when it holds anything
 * that is not an `AuthFlowResult` — that value is not ours, so it is left in
 * the URL untouched.
 *
 * `url` defaults to `router.url`. Pass the URL explicitly when calling before
 * the initial navigation has finished, while `router.url` is still `/`.
 *
 * pmd-online's `?twitchLink=` (the Travelling Pokémon pane's Twitch link) is a
 * separate parameter and is not read here.
 */
export function readAuthFlowResult(router: Router, url: string = router.url): AuthFlowResult | null {
    const tree = router.parseUrl(url);
    const { [AUTH_FLOW_PARAM]: value, ...rest } = tree.queryParams;
    if (typeof value !== 'string' || !RESULTS.has(value)) return null;
    tree.queryParams = rest;
    void router.navigateByUrl(tree, { replaceUrl: true });
    return value as AuthFlowResult;
}
