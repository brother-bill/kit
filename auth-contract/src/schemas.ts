/**
 * The components api-time's auth routes reach. Converted from
 * openapi/schemas/auth.yaml by libs/contracts' scripts/yaml-to-zod (one-time
 * conversion). Their component ids are libs/contracts' (its registry's
 * `componentIds`), which re-exports these very objects.
 */
import { z } from 'zod';

export const TwitchLink = z.strictObject({
    id: z.string().meta({ description: 'Twitch user id (brobot\'s userOauthId)' }),
    login: z.string().meta({ description: 'Twitch login handle' }),
    displayName: z.string().meta({ description: 'Twitch display name' }),
});
export type TwitchLink = z.infer<typeof TwitchLink>;

export const UserLinks = z.strictObject({
    twitch: TwitchLink.optional(),
}).meta({ description: 'Accounts linked to this user besides the one they sign in with (brobot migration plan §3). Always present on current-user; empty when nothing is linked.' });
export type UserLinks = z.infer<typeof UserLinks>;

export const AuthProviderName = z.enum(['google', 'twitch', 'discord']).meta({ description: 'A sign-in provider. Each user can hold at most one identity per provider.' });
export type AuthProviderName = z.infer<typeof AuthProviderName>;

export const AuthIdentity = z.strictObject({
    provider: AuthProviderName,
    displayName: z.string().meta({ description: 'The name the provider shows for this identity' }),
    email: z.email().nullable().meta({ description: 'Email the provider reported, or null when it reported none (a Twitch or Discord account without a verified email, for one)' }),
    emailVerified: z.boolean().meta({ description: 'Whether the provider says it has verified that email' }),
    linkedAt: z.iso.datetime({ offset: true }).meta({ description: 'When this identity was linked to the account' }),
}).meta({ description: 'One way to sign in to this account. The provider\'s own user id (the provider subject: the Google sub, the Twitch user id, the Discord user id) is deliberately not exposed. A Discord identity comes from GET /auth/discord (sign-in) or GET /auth/discord/link (linking it to the signed-in user), both returning through GET /auth/discord/callback; its email is the one Discord reports, and emailVerified is Discord\'s verified flag.' });
export type AuthIdentity = z.infer<typeof AuthIdentity>;

export const UserPublic = z.strictObject({
    id: z.int().min(1).meta({ description: 'User ID' }),
    name: z.string().min(1).max(200).meta({ description: 'User display name' }),
    email: z.email().max(200).meta({ description: 'User email address' }),
    created_at: z.iso.datetime({ offset: true }).meta({ description: 'Account creation timestamp' }),
    links: UserLinks.optional(),
    identities: z.array(AuthIdentity).optional().meta({ description: 'Every sign-in identity on this account, oldest first. Always present on current-user, with at least one entry; optional in the schema only so that consumers\' typed fixtures predating it still compile, as with `links`.' }),
});
export type UserPublic = z.infer<typeof UserPublic>;

export const AuthProvidersResponse = z.strictObject({
    google: z.boolean().meta({ description: 'Google sign-in is configured' }),
    twitch: z.boolean().meta({ description: 'Twitch sign-in is configured' }),
    discord: z.boolean().optional().meta({ description: 'Discord sign-in is configured; absent reads as false' }),
    browserBearerSignin: z.boolean().optional().meta({ description: 'Optional readiness flag; consumers MUST treat absence as false. True only when complete Twitch sign-in, bearer redemption and pending-confirmation are enabled and configured. Existing linking credentials alone must never enable it.' }),
}).meta({ description: 'Which sign-in providers this server has configured. A frontend hides a provider that is off rather than offering a button that fails.' });
export type AuthProvidersResponse = z.infer<typeof AuthProvidersResponse>;

export const PendingLink = z.strictObject({
    provider: AuthProviderName,
    displayName: z.string().meta({ description: 'The waiting identity\'s name at that provider' }),
    existingProviders: z.array(AuthProviderName).min(1).meta({ description: 'Providers the matched account already signs in with' }),
    emailHint: z.string().meta({ description: 'The matched account\'s email, masked so that it confirms which account is meant without disclosing the address, e.g. b•••@gmail.com' }),
    expiresAt: z.iso.datetime({ offset: true }).meta({ description: 'When the pending link lapses unconfirmed' }),
}).meta({ description: 'A sign-in that matched an existing account by email but used a provider that account does not have yet. Nothing is linked until the user proves they own the account by signing in with one of existingProviders; the link then completes and the flow returns with auth=linked. Expires unconfirmed. A Discord sign-in reaches this only with a verified email; an unverified or missing one ends in email_unverified instead (GET /auth/discord/callback). Exposes only the masked email hint and this metadata, never the target user id or provider subject (for Discord, its user id).' });
export type PendingLink = z.infer<typeof PendingLink>;

export const UnlinkIdentityConflictCode = z.enum(['last_identity', 'twitch_pokemon_away']).meta({ description: 'Why an identity cannot be unlinked. last_identity: it is the only way left to sign in to the account. twitch_pokemon_away: Pokémon from that Twitch account are in PMD, and the link is what authorises sending them back.' });
export type UnlinkIdentityConflictCode = z.infer<typeof UnlinkIdentityConflictCode>;

export const UnlinkIdentityConflict = z.strictObject({
    code: UnlinkIdentityConflictCode,
    message: z.string().meta({ description: 'Human-readable explanation' }),
}).meta({ description: 'The 409 body of DELETE /auth/identities/{provider}' });
export type UnlinkIdentityConflict = z.infer<typeof UnlinkIdentityConflict>;

export const AuthFlowResult = z.enum(['signed_in', 'linked', 'link_required', 'link_mismatch', 'denied', 'email_unverified', 'identity_in_use', 'not_configured', 'provider_unavailable']).meta({ description: 'The value of the auth query parameter that a browser-redirect auth flow appends when it returns to the app (origin + returnUrl). GET /auth/google, GET /auth/twitch and GET /auth/discord start sign-in (origin and returnUrl query parameters); GET /auth/google/link and GET /auth/discord/link start linking Google or Discord to the signed-in user; and GET /auth/google/callback, GET /auth/twitch/callback and GET /auth/discord/callback are where each provider returns. Discord is asked for the scopes identify email; it creates a new account only for a verified email, and an unverified or missing email answers email_unverified unless that Discord user id is already linked to an account, which it then signs in to. The Discord user id is never exposed. GET /auth/twitch/link links Twitch for pmd-online\'s Travelling Pokémon pane and keeps reporting through its own twitchLink parameter (TRANSFER_ERRORS in libs/pmd-shared/pmd-contracts), not this one.\nCookie mode is the default. GET /auth/google and GET /auth/twitch optionally accept responseMode=bearer with codeChallenge and codeChallengeMethod=S256. All three must be supplied together; partial parameters, plain challenges and unsupported methods are rejected. codeChallenge is the canonical 43-character unpadded base64url encoding of the SHA-256 digest of the RFC 7636 verifier.\nSuccessful bearer callbacks return to the validated origin and safe returnUrl with auth=signed_in, linked or link_mismatch and authCode=<opaque completion code>. No access, refresh, ID or provider tokens appear in redirect URLs. Failure redirects carry only the existing auth result, never authCode. Redeem the code once using POST /auth/browser/complete with the verifier and browser-binding cookie.\nsigned_in: signed in.\nlinked: the provider was linked to the signed-in account, or a pending link was confirmed.\nlink_required: the sign-in matched an existing account by email; read GET /auth/link/pending and sign in with one of its existingProviders.\nlink_mismatch: a pending link was confirmed by signing in to a different account than the one it matched; nothing was linked.\ndenied: the user declined at the provider.\nemail_unverified: the provider has not verified the email that would have matched or created the account (for Discord, also a missing email, unless that Discord identity is already linked).\nidentity_in_use: that provider identity already belongs to another account.\nnot_configured: this server has that provider switched off (see GET /auth/providers).\nprovider_unavailable: the provider failed or could not be reached.' });
export type AuthFlowResult = z.infer<typeof AuthFlowResult>;

export const AuthFlowRefusal = z.strictObject({
    code: AuthFlowResult,
    message: z.string().meta({ description: 'Human-readable explanation' }),
}).meta({ description: 'The 403 and 409 body of POST /auth/google/id-token: a sign-in that signed nobody in, carrying the AuthFlowResult code the redirect flows put in ?auth=. 409 link_required: the email belongs to an account that signs in another way; nothing was linked. 403 email_unverified: Google has not verified the email.' });
export type AuthFlowRefusal = z.infer<typeof AuthFlowRefusal>;

export const TokenPair = z.strictObject({
    accessToken: z.string().meta({ description: 'JWT access token' }),
    refreshToken: z.string().meta({ description: 'JWT refresh token' }),
});
export type TokenPair = z.infer<typeof TokenPair>;

export const RefreshTokenRequest = z.strictObject({
    refreshToken: z.string().max(4096).optional().meta({ description: 'Refresh token (optional if sent via cookie)' }),
});
export type RefreshTokenRequest = z.infer<typeof RefreshTokenRequest>;

export const SseTokenResponse = z.strictObject({
    sseToken: z.string().meta({ description: 'SSE authentication token' }),
    expiresIn: z.int().min(1).meta({ description: 'Token expiration time in seconds' }),
}).meta({ description: 'GET /auth/sse-token and POST /auth/sse-token/refresh.' });
export type SseTokenResponse = z.infer<typeof SseTokenResponse>;

export const TwitchLinkStartResponse = z.strictObject({
    url: z.url().meta({ description: 'The Twitch authorize URL to navigate the browser to' }),
}).meta({ description: 'GET /auth/twitch/link asked with Accept: application/json, by a client holding a Bearer token that cannot navigate with a header (pmd-online). It navigates to url itself; a browser asking for HTML is redirected there instead.' });
export type TwitchLinkStartResponse = z.infer<typeof TwitchLinkStartResponse>;

export const GoogleIdTokenRequest = z.strictObject({
    idToken: z.string().max(8192).meta({ description: 'Google ID token from native sign-in' }),
    includeAuthResult: z.boolean().optional().meta({ description: 'Optional opt-in to linked or link_mismatch confirmation outcomes' }),
});
export type GoogleIdTokenRequest = z.infer<typeof GoogleIdTokenRequest>;

export const BrowserAuthCompleteRequest = z.strictObject({
    code: z.string().min(1).max(512).meta({ description: 'Opaque, single-use browser completion code from authCode' }),
    codeVerifier: z.string().min(43).max(128).regex(/^[A-Za-z0-9._~-]{43,128}(?![\s\S])/).meta({ description: 'RFC 7636 verifier whose SHA-256 digest matches the transaction challenge' }),
});
export type BrowserAuthCompleteRequest = z.infer<typeof BrowserAuthCompleteRequest>;

export const GoogleSignInResponse = z.strictObject({
    authResult: z.enum(['linked', 'link_mismatch']).optional().meta({ description: 'Pending-link confirmation outcome, exposed only on opt-in' }),
}).meta({ description: 'The Google ID-token sign-in answers with the session cookies alone, so the body carries no credentials: only the confirmation outcome, and only when includeAuthResult=true. TokenPair itself is unchanged.' });
export type GoogleSignInResponse = z.infer<typeof GoogleSignInResponse>;

export const GoogleLinkStartResponse = z.strictObject({
    url: z.url().meta({ description: 'The Google authorize URL to navigate the browser to' }),
}).meta({ description: 'Authenticated GET /auth/google/link with Accept: application/json returns the authorize URL rather than redirecting, following TwitchLinkStartResponse. Bearer clients send Authorization on this API call, then navigate to url without an Authorization header.' });
export type GoogleLinkStartResponse = z.infer<typeof GoogleLinkStartResponse>;

export const DiscordLinkStartResponse = z.strictObject({
    url: z.url().meta({ description: 'The Discord authorize URL to navigate the browser to' }),
}).meta({ description: 'Authenticated GET /auth/discord/link with Accept: application/json returns the authorize URL rather than redirecting, following GoogleLinkStartResponse; pmd-online\'s bearer client asks this way. Bearer clients send Authorization on this API call, then navigate to url without an Authorization header.' });
export type DiscordLinkStartResponse = z.infer<typeof DiscordLinkStartResponse>;

export const CliLoginClient = z.enum(['fleet-cli']).meta({ description: 'Which command-line client is asking to sign in. The approval page shows it beside the hostname, so it is a closed list.' });
export type CliLoginClient = z.infer<typeof CliLoginClient>;

export const CliLoginStartRequest = z.strictObject({
    client: CliLoginClient,
    hostname: z.string().min(1).max(255).meta({ description: 'The machine the CLI runs on, as it names itself; shown on the approval page' }),
}).meta({ description: 'POST /auth/cli/start: a device grant (RFC 8628) in all but name. The CLI asks for a code, a person approves it in a browser that is already signed in, and the CLI collects the token pair from /auth/cli/token.' });
export type CliLoginStartRequest = z.infer<typeof CliLoginStartRequest>;

export const CliLoginStartResponse = z.strictObject({
    deviceCode: z.string().min(43).max(43).meta({ description: '32 random bytes, base64url. The CLI\'s secret, sent only to /auth/cli/token; never shown to a browser.' }),
    userCode: z.string().min(9).max(9).meta({ description: 'What the person checks on the approval page, like BCDF-GHJK, from an alphabet with no vowels and no look-alike characters.' }),
    verificationUri: z.url().meta({ description: 'The approval page, <site>/admin/cli-login' }),
    verificationUriComplete: z.url().meta({ description: 'verificationUri with ?code=<userCode>' }),
    interval: z.int().min(1).meta({ description: 'Seconds to wait between polls of /auth/cli/token' }),
    expiresIn: z.int().min(1).meta({ description: 'Seconds until the codes expire' }),
});
export type CliLoginStartResponse = z.infer<typeof CliLoginStartResponse>;

export const CliLoginTokenRequest = z.strictObject({
    deviceCode: z.string().min(1).max(128).meta({ description: 'The deviceCode /auth/cli/start returned' }),
});
export type CliLoginTokenRequest = z.infer<typeof CliLoginTokenRequest>;

export const CliLoginTokenErrorCode = z.enum(['authorization_pending', 'slow_down', 'access_denied', 'expired_token']).meta({ description: 'Why POST /auth/cli/token has no token pair yet, as RFC 8628 §3.5 names it. authorization_pending: nobody has approved or denied the code; poll again after interval. slow_down: polled sooner than interval after the last poll; wait five seconds longer from now on. access_denied: denied in the browser. expired_token: the code expired, was already redeemed, or was never issued.' });
export type CliLoginTokenErrorCode = z.infer<typeof CliLoginTokenErrorCode>;

export const CliLoginTokenError = z.strictObject({
    code: CliLoginTokenErrorCode,
    message: z.string().meta({ description: 'Human-readable explanation' }),
}).meta({ description: 'The 400 body of POST /auth/cli/token. The exception filter\'s envelope (statusCode, timestamp, path) comes with it.' });
export type CliLoginTokenError = z.infer<typeof CliLoginTokenError>;

export const CliLoginStatus = z.enum(['pending', 'approved', 'denied']).meta({ description: 'Where a CLI sign-in request stands' });
export type CliLoginStatus = z.infer<typeof CliLoginStatus>;

export const CliLoginRequest = z.strictObject({
    userCode: z.string().meta({ description: 'The user code, normalised (upper case, with its dash)' }),
    client: CliLoginClient,
    hostname: z.string().meta({ description: 'The machine the CLI said it runs on. Self-reported, not verified.' }),
    status: CliLoginStatus,
    expiresAt: z.iso.datetime({ offset: true }).meta({ description: 'When the request expires' }),
}).meta({ description: 'GET /auth/cli/requests/{userCode}: what the approval page shows before the person approves or denies. Never carries the deviceCode.' });
export type CliLoginRequest = z.infer<typeof CliLoginRequest>;

export const CliLoginDecisionRequest = z.strictObject({
    userCode: z.string().min(1).max(32).meta({ description: 'The code the CLI printed. Case, spaces and the dash are ignored.' }),
});
export type CliLoginDecisionRequest = z.infer<typeof CliLoginDecisionRequest>;

export const OAuthProfile = z.strictObject({
    providerId: z.string().meta({ description: 'OAuth provider user ID' }),
    provider: z.string().meta({ description: 'OAuth provider name (e.g., "google")' }),
    email: z.email().meta({ description: 'Email from OAuth provider' }),
    name: z.string().meta({ description: 'Name from OAuth provider' }),
});
export type OAuthProfile = z.infer<typeof OAuthProfile>;
