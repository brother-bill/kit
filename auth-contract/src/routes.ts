/**
 * api-time's `/auth/*` routes. Converted from openapi/paths/auth.yaml by
 * libs/contracts' scripts/yaml-to-zod (one-time conversion); libs/contracts
 * builds them into api-time's document and binds them (`httpRoutes.auth`).
 */
import { defineRoute, doc } from '@singularity/http-contract';
import { z } from 'zod';
import { AuthFlowRefusal, AuthProviderName, AuthProvidersResponse, BrowserAuthCompleteRequest, CliLoginDecisionRequest, CliLoginRequest, CliLoginStartRequest, CliLoginStartResponse, CliLoginTokenError, CliLoginTokenRequest, GoogleIdTokenRequest, GoogleLinkStartResponse, GoogleSignInResponse, PendingLink, RefreshTokenRequest, SseTokenResponse, TokenPair, UnlinkIdentityConflict, UserPublic } from './schemas';
import { ErrorResponse } from './error-response';

export const getCurrentUser = defineRoute({
    operationId: 'getCurrentUser',
    method: 'get',
    path: '/auth/current-user',
    tags: ['Auth'],
    summary: 'Get current user',
    description: 'Returns the currently authenticated user\'s profile',
    responses: {
        200: { description: 'Current user profile', body: UserPublic },
        401: { description: 'Not authenticated', body: ErrorResponse },
    },
});

export const refreshToken = defineRoute({
    operationId: 'refreshToken',
    method: 'post',
    path: '/auth/refresh',
    tags: ['Auth'],
    security: [],
    summary: 'Refresh access token',
    description: 'Exchange a refresh token for a new access token',
    body: { schema: RefreshTokenRequest, required: false },
    responses: {
        200: { description: 'New token pair', body: TokenPair },
        401: { description: 'Invalid or expired refresh token', body: ErrorResponse },
    },
});

export const getSseToken = defineRoute({
    operationId: 'getSseToken',
    method: 'get',
    path: '/auth/sse-token',
    tags: ['Auth'],
    summary: 'Get SSE token',
    description: 'Get a token for Server-Sent Events authentication',
    responses: {
        200: { description: 'SSE authentication token', body: SseTokenResponse },
        401: { description: 'Not authenticated', body: ErrorResponse },
    },
});

export const startGoogleLink = defineRoute({
    operationId: 'startGoogleLink',
    method: 'get',
    path: '/auth/google/link',
    tags: ['Auth'],
    summary: 'Start linking Google to the authenticated user',
    description: 'With Accept: application/json and Authorization: Bearer, returns {url} following TwitchLinkStartResponse\'s pattern. The client then navigates to url; it need not navigate with Authorization. HTML browser navigation redirects to that URL instead. origin must be allowed and returnUrl safe; callback outcomes use AuthFlowResult.',
    query: z.object({
        origin: z.url().optional().meta({ description: 'Allowed app origin' }),
        returnUrl: z.string().optional().meta({ description: 'Safe app-relative return path' }),
    }),
    responses: {
        200: { description: 'JSON start for Accept application/json', body: GoogleLinkStartResponse },
        302: { description: 'HTML navigation to the Google authorize URL' },
        401: { description: 'Not authenticated', body: ErrorResponse },
    },
});

export const completeBrowserAuth = defineRoute({
    operationId: 'completeBrowserAuth',
    method: 'post',
    path: '/auth/browser/complete',
    tags: ['Auth'],
    security: [],
    summary: 'Redeem browser authentication for bearer tokens',
    description: 'Redeems an opaque completion code once, using its RFC 7636 verifier. Requires an explicit allowed HTTP Origin equal to the transaction origin and the browser-binding cookie. There is no native or no-Origin fallback. Call through the app\'s same-origin /api with credentials. Every response, including errors, is Cache-Control: no-store. No tokens are placed in redirect URLs.',
    headers: z.object({
        Origin: z.url().meta({ description: 'Explicit allowed HTTP origin, equal to the transaction origin' }),
    }),
    body: BrowserAuthCompleteRequest,
    responses: {
        200: { description: 'Bearer token pair', body: TokenPair, headers: z.object({
            'Cache-Control': z.enum(['no-store']).optional().meta({ description: 'All completion responses must be no-store' }),
        }) },
        400: { description: 'Malformed input', body: ErrorResponse, headers: z.object({
            'Cache-Control': z.enum(['no-store']).optional().meta({ description: 'All completion responses must be no-store' }),
        }) },
        401: { description: 'Invalid, expired or replayed code, or Origin/browser-binding mismatch', body: ErrorResponse, headers: z.object({
            'Cache-Control': z.enum(['no-store']).optional().meta({ description: 'All completion responses must be no-store' }),
        }) },
        429: { description: 'Too many completion attempts', body: ErrorResponse, headers: z.object({
            'Cache-Control': z.enum(['no-store']).optional().meta({ description: 'All completion responses must be no-store' }),
        }) },
        503: { description: 'Temporary service unavailability', body: ErrorResponse, headers: z.object({
            'Cache-Control': z.enum(['no-store']).optional().meta({ description: 'All completion responses must be no-store' }),
        }) },
    },
});

export const authenticateWithGoogleIdToken = defineRoute({
    operationId: 'authenticateWithGoogleIdToken',
    method: 'post',
    path: '/auth/google/id-token',
    tags: ['Auth'],
    security: [],
    summary: 'Authenticate with Google ID token',
    description: 'Sets the session cookies and returns no credentials: the body holds no access or refresh token. Optional includeAuthResult=true in the request body exposes linked or link_mismatch on success. Cookie-dependent pending-link confirmation must use credentials on the app\'s same-origin /api, as must pending-link GET and DELETE calls. link_required and email_unverified refusals are unchanged.',
    body: GoogleIdTokenRequest,
    responses: {
        200: { description: 'Authentication successful', body: GoogleSignInResponse },
        401: { description: 'Invalid ID token', body: ErrorResponse },
        403: { description: 'email_unverified: Google has not verified the email in the token', body: AuthFlowRefusal },
        409: { description: 'link_required: the email belongs to an account that signs in another way; sign in with that first to link Google. Nothing was linked', body: AuthFlowRefusal },
    },
});

export const logout = defineRoute({
    operationId: 'logout',
    method: 'post',
    path: '/auth/logout',
    tags: ['Auth'],
    summary: 'Logout',
    description: doc`
        Revokes the refresh token (from a JSON body's \`refreshToken\`, for a
        native client, or else the refreshToken cookie) and clears the auth
        cookies. Callable signed out, and idempotent: a missing, invalid or
        already revoked token is answered 204 all the same.
    `,
    responses: {
        204: { description: 'Successfully logged out' },
        400: { description: 'The request body is not valid JSON', body: ErrorResponse },
    },
});

export const getAuthProviders = defineRoute({
    operationId: 'getAuthProviders',
    method: 'get',
    path: '/auth/providers',
    tags: ['Auth'],
    security: [],
    summary: 'List configured sign-in providers',
    description: 'Which sign-in providers this server has configured. Public, so a sign-in page can hide a provider that is off before anyone signs in.',
    responses: {
        200: { description: 'Provider availability', body: AuthProvidersResponse },
        429: { description: 'Too many requests from this client', body: ErrorResponse },
    },
});

export const getPendingLink = defineRoute({
    operationId: 'getPendingLink',
    method: 'get',
    path: '/auth/link/pending',
    tags: ['Auth'],
    security: [],
    summary: 'Get the pending link',
    description: 'The sign-in waiting to be linked after a flow returned with auth=link_required. It is identified by the httpOnly cookie that flow set, not by a session: the user is not signed in yet, which is why the matched email comes back masked. Use credentials on the app\'s same-origin /api; no target user id or provider subject is exposed.',
    responses: {
        200: { description: 'The pending link', body: PendingLink },
        404: { description: 'Nothing is pending, or it has expired', body: ErrorResponse },
    },
});

export const cancelPendingLink = defineRoute({
    operationId: 'cancelPendingLink',
    method: 'delete',
    path: '/auth/link/pending',
    tags: ['Auth'],
    security: [],
    summary: 'Cancel the pending link',
    description: 'Discards the pending link and its cookie. Nothing is linked, and the account it matched is unchanged. Use credentials on the app\'s same-origin /api.',
    responses: {
        204: { description: 'Cancelled' },
        404: { description: 'Nothing is pending, or it has expired', body: ErrorResponse },
    },
});

export const unlinkIdentity = defineRoute({
    operationId: 'unlinkIdentity',
    method: 'delete',
    path: '/auth/identities/{provider}',
    tags: ['Auth'],
    summary: 'Unlink a sign-in identity',
    description: 'Removes one way of signing in to the current user. Refused while it is the last one, and for Twitch while any Pokémon from that Twitch account is in PMD.',
    params: z.object({
        provider: AuthProviderName.meta({ description: 'The provider whose identity to unlink' }),
    }),
    responses: {
        200: { description: 'The current user without that identity', body: UserPublic },
        401: { description: 'Not authenticated', body: ErrorResponse },
        404: { description: 'No identity from that provider is linked', body: ErrorResponse },
        409: { description: 'The identity cannot be unlinked; the code says why', body: UnlinkIdentityConflict },
        502: { description: 'Twitch only: brobot could not be asked whether any Pokémon are away, and an unlink that could not be checked is not allowed', body: ErrorResponse },
    },
});

export const startCliLogin = defineRoute({
    operationId: 'startCliLogin',
    method: 'post',
    path: '/auth/cli/start',
    tags: ['Auth'],
    security: [],
    summary: 'Start a command-line sign-in (device grant)',
    description: 'Issues a device code for the CLI and a user code for the person, valid for expiresIn seconds. The person opens verificationUriComplete in a browser that is signed in, checks the user code and approves; the CLI polls /auth/cli/token. Rate-limited per address.',
    body: CliLoginStartRequest,
    responses: {
        200: { description: 'The codes and where to approve them', body: CliLoginStartResponse },
        400: { description: 'Malformed input', body: ErrorResponse },
        429: { description: 'Too many starts from this address', body: ErrorResponse },
        503: { description: 'The code store is unavailable', body: ErrorResponse },
    },
});

export const pollCliLogin = defineRoute({
    operationId: 'pollCliLogin',
    method: 'post',
    path: '/auth/cli/token',
    tags: ['Auth'],
    security: [],
    summary: 'Collect the token pair of an approved command-line sign-in',
    description: 'Once the user code is approved, answers the approver\'s token pair, the one a native sign-in gets, exactly once: the device code is consumed atomically. Until then, 400 with a CliLoginTokenError code. Rate-limited per address. Every response is Cache-Control: no-store.',
    body: CliLoginTokenRequest,
    responses: {
        200: { description: 'The approver\'s token pair', body: TokenPair },
        400: { description: 'authorization_pending, slow_down, access_denied or expired_token; or a malformed body, which carries no code', body: CliLoginTokenError },
        429: { description: 'Too many polls from this address', body: ErrorResponse },
        503: { description: 'The code store is unavailable', body: ErrorResponse },
    },
});

export const getCliLoginRequest = defineRoute({
    operationId: 'getCliLoginRequest',
    method: 'get',
    path: '/auth/cli/requests/{userCode}',
    tags: ['Auth'],
    summary: 'Read a command-line sign-in request for the approval page',
    description: 'The client, hostname, status and expiry behind a user code, for the signed-in person deciding whether to approve it. Never the device code.',
    params: z.object({
        userCode: z.string().meta({ description: 'The code the CLI printed; case, spaces and the dash are ignored' }),
    }),
    responses: {
        200: { description: 'The request', body: CliLoginRequest },
        401: { description: 'Not authenticated', body: ErrorResponse },
        404: { description: 'No request has that code, or it expired or was collected', body: ErrorResponse },
    },
});

export const approveCliLogin = defineRoute({
    operationId: 'approveCliLogin',
    method: 'post',
    path: '/auth/cli/approve',
    tags: ['Auth'],
    summary: 'Approve a command-line sign-in as the signed-in user',
    description: 'Binds the signed-in user to the pending request, so the CLI\'s next poll of /auth/cli/token collects a token pair for that user. Approving again as the same user is a no-op.',
    body: CliLoginDecisionRequest,
    responses: {
        204: { description: 'Approved' },
        401: { description: 'Not authenticated', body: ErrorResponse },
        404: { description: 'No request has that code, or it expired or was collected', body: ErrorResponse },
        409: { description: 'The request was already approved or denied otherwise', body: ErrorResponse },
    },
});

export const denyCliLogin = defineRoute({
    operationId: 'denyCliLogin',
    method: 'post',
    path: '/auth/cli/deny',
    tags: ['Auth'],
    summary: 'Deny a command-line sign-in',
    description: 'The CLI\'s next poll of /auth/cli/token answers access_denied. Denying again as the same user is a no-op.',
    body: CliLoginDecisionRequest,
    responses: {
        204: { description: 'Denied' },
        401: { description: 'Not authenticated', body: ErrorResponse },
        404: { description: 'No request has that code, or it expired or was collected', body: ErrorResponse },
        409: { description: 'The request was already approved or denied otherwise', body: ErrorResponse },
    },
});

export const authRoutes = [
    getCurrentUser,
    refreshToken,
    getSseToken,
    startGoogleLink,
    completeBrowserAuth,
    authenticateWithGoogleIdToken,
    logout,
    getAuthProviders,
    getPendingLink,
    cancelPendingLink,
    unlinkIdentity,
    startCliLogin,
    pollCliLogin,
    getCliLoginRequest,
    approveCliLogin,
    denyCliLogin,
] as const;
