// Specs are not bundled into an app, so this one may load the contract's zod
// definitions (eslint.config.mjs allows value imports in specs only).
import * as contract from '@singularity/auth-contract';
import type { CallableRoute } from '@singularity/ngx-utils';
import * as local from './auth-routes';

/** The local routes, each beside the contract definition it copies. */
const PAIRS: readonly (readonly [CallableRoute, CallableRoute])[] = [
    [local.getCurrentUser, contract.getCurrentUser],
    [local.refreshToken, contract.refreshToken],
    [local.logout, contract.logout],
    [local.authenticateWithGoogleIdToken, contract.authenticateWithGoogleIdToken],
    [local.unlinkIdentity, contract.unlinkIdentity],
    [local.getAuthProviders, contract.getAuthProviders],
    [local.getPendingLink, contract.getPendingLink],
    [local.cancelPendingLink, contract.cancelPendingLink],
];

/** A body as `callRoute` reads it: absent, or its media type and whether it may be left out. */
function bodyOf(route: CallableRoute): { readonly contentType: string; readonly required: boolean } | undefined {
    const body = route.body;
    if (body === undefined) return undefined;
    if ('_zod' in body) return { contentType: 'application/json', required: true };
    return { contentType: body.contentType ?? 'application/json', required: body.required !== false };
}

describe('auth-routes', () => {
    it('copies every route ngx-auth calls, and only those', () => {
        const routes = Object.values(local).filter(value => typeof value === 'object' && !Array.isArray(value));
        expect(routes).toHaveLength(PAIRS.length);
        expect(new Set(PAIRS.map(([copy]) => copy))).toEqual(new Set(routes));
    });

    it.each(PAIRS.map(([copy, definition]) => [definition.operationId, copy, definition] as const))(
        '%s matches the contract',
        (_, copy, definition) => {
            expect(copy.operationId).toBe(definition.operationId);
            expect(copy.method).toBe(definition.method);
            expect(copy.path).toBe(definition.path);
            expect(bodyOf(copy)).toEqual(bodyOf(definition));
            // No query or headers: callRoute would send only the keys a route
            // declares, so a contract route gaining one needs it copied too.
            expect(copy.query).toBeUndefined();
            expect(definition.query).toBeUndefined();
            expect(copy.headers).toBeUndefined();
            expect(definition.headers).toBeUndefined();
            // callRoute fills the path from its template; the copy carries
            // params as a type only.
            expect(copy.params).toBeUndefined();
            expect(Object.keys(definition.params?.shape ?? {})).toEqual(
                [...definition.path.matchAll(/\{([^{}]+)\}/g)].map(match => match[1]),
            );
        },
    );

    it('carries no zod schema at run time', () => {
        for (const [copy] of PAIRS) {
            expect(JSON.stringify(copy)).not.toContain('_zod');
            if (copy.body !== undefined) expect('_zod' in copy.body || 'schema' in copy.body).toBe(false);
        }
    });

    it('lists the AuthFlowResult values as the contract does, in its order', () => {
        expect(local.AUTH_FLOW_RESULTS).toEqual(contract.AuthFlowResult.options);
    });
});
