/**
 * What ngx-auth needs at run time from `@singularity/auth-contract`, without
 * zod: the api-time auth routes {@link AuthApi} calls, in the shape ngx-utils'
 * `callRoute` reads (`CallableRoute`: operation id, method, path template
 * and, where the route has a request body, its media type), and the
 * `AuthFlowResult` values `readAuthFlowResult` accepts.
 *
 * They are copied here, not imported from `@singularity/auth-contract`,
 * because importing that package as a value loads zod and every schema and
 * route in it, and an app loads ngx-auth at startup (`authProvider`,
 * `AuthService`, `SessionStore`'s default endpoints). That put about 480 kB
 * in client-time's initial bundle (#1778). So only types come from the
 * contract (`import type`, erased at compile time; `eslint.config.mjs`
 * enforces it), and `auth-routes.spec.ts` holds each entry to the
 * contract's definition, so a contract change fails that spec rather than a
 * request.
 *
 * `params` and `body` carry the contract's zod schema types for `callRoute`'s
 * input typing only. At run time `callRoute` fills the path from its
 * template, so `params` is undefined, and reads a body's `contentType`, so
 * the body is a plain `{ contentType }` object with no schema in it.
 */
import type * as contract from '@singularity/auth-contract';
import type { AuthFlowResult } from '@singularity/auth-contract';
import type { CallableRoute, CallableRouteBody } from '@singularity/ngx-utils';

type Schema = CallableRouteBody['schema'];

/** A JSON request body typed as `S`. At run time, only its media type. */
function jsonBody<S extends Schema>(): CallableRouteBody<S> {
    return { contentType: 'application/json' } as unknown as CallableRouteBody<S>;
}

/** {@link jsonBody}, for a route whose body may be left out. */
function optionalJsonBody<S extends Schema>(): CallableRouteBody<S> & { readonly required: false } {
    return { contentType: 'application/json', required: false } as unknown as CallableRouteBody<S> & { readonly required: false };
}

/** The path parameters' type, for `callRoute`'s input. Undefined at run time: the path template names them. */
function pathParams<S extends NonNullable<CallableRoute['params']>>(): S {
    return undefined as unknown as S;
}

export const getCurrentUser = {
    operationId: 'getCurrentUser',
    method: 'get',
    path: '/auth/current-user',
} as const satisfies CallableRoute;

export const refreshToken = {
    operationId: 'refreshToken',
    method: 'post',
    path: '/auth/refresh',
    body: optionalJsonBody<typeof contract.RefreshTokenRequest>(),
} as const satisfies CallableRoute;

export const logout = {
    operationId: 'logout',
    method: 'post',
    path: '/auth/logout',
} as const satisfies CallableRoute;

export const authenticateWithGoogleIdToken = {
    operationId: 'authenticateWithGoogleIdToken',
    method: 'post',
    path: '/auth/google/id-token',
    body: jsonBody<typeof contract.GoogleIdTokenRequest>(),
} as const satisfies CallableRoute;

export const unlinkIdentity = {
    operationId: 'unlinkIdentity',
    method: 'delete',
    path: '/auth/identities/{provider}',
    params: pathParams<typeof contract.unlinkIdentity.params>(),
} as const satisfies CallableRoute;

export const getAuthProviders = {
    operationId: 'getAuthProviders',
    method: 'get',
    path: '/auth/providers',
} as const satisfies CallableRoute;

export const getPendingLink = {
    operationId: 'getPendingLink',
    method: 'get',
    path: '/auth/link/pending',
} as const satisfies CallableRoute;

export const cancelPendingLink = {
    operationId: 'cancelPendingLink',
    method: 'delete',
    path: '/auth/link/pending',
} as const satisfies CallableRoute;

/** `AuthFlowResult.options`: the contract's enum values, in its order. */
export const AUTH_FLOW_RESULTS: readonly AuthFlowResult[] = [
    'signed_in',
    'linked',
    'link_required',
    'link_mismatch',
    'denied',
    'email_unverified',
    'identity_in_use',
    'not_configured',
    'provider_unavailable',
];
