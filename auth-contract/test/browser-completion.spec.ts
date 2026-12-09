import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
    AuthFlowRefusal,
    AuthProvidersResponse,
    BrowserAuthCompleteRequest,
    DiscordLinkStartResponse,
    GoogleIdTokenRequest,
    GoogleLinkStartResponse,
    GoogleSignInResponse,
    TokenPair,
} from '../src';

// The very schemas api-time validates with and libs/contracts re-exports.
const providers = AuthProvidersResponse;
const complete = BrowserAuthCompleteRequest;
const googleResponse = GoogleSignInResponse;
const tokens: TokenPair = { accessToken: 'access', refreshToken: 'refresh' };

void describe('browser bearer readiness', () => {
    void test('preserves the old provider payload and treats absent readiness as false', () => {
        const legacy = { google: true, twitch: true };
        assert.deepEqual(AuthProvidersResponse.parse(legacy), legacy);
        const parsed = providers.parse(legacy);
        assert.deepEqual(parsed, legacy);
        assert.equal(parsed.browserBearerSignin ?? false, false);
    });

    void test('accepts explicit readiness independently of provider availability', () => {
        for (const browserBearerSignin of [false, true]) {
            const payload = { google: true, twitch: true, browserBearerSignin };
            assert.deepEqual(providers.parse(payload), payload);
        }
        assert.equal(providers.safeParse({ google: true, twitch: true, browserBearerSignin: 'true' }).success, false);
    });
});

void describe('BrowserAuthCompleteRequest', () => {
    const request: BrowserAuthCompleteRequest = { code: 'opaque-code', codeVerifier: 'a'.repeat(43) };

    void test('accepts RFC 7636 verifier boundaries and unreserved characters', () => {
        assert.deepEqual(complete.parse(request), request);
        assert.equal(complete.safeParse({ ...request, codeVerifier: 'Z9._~-'.repeat(21) + 'ab' }).success, true);
    });

    for (const [name, malformed] of [
        ['missing code', { codeVerifier: request.codeVerifier }],
        ['empty code', { ...request, code: '' }],
        ['non-string code', { ...request, code: 123 }],
        ['missing verifier', { code: request.code }],
        ['short verifier', { ...request, codeVerifier: 'a'.repeat(42) }],
        ['long verifier', { ...request, codeVerifier: 'a'.repeat(129) }],
        ['padded verifier', { ...request, codeVerifier: 'a'.repeat(43) + '=' }],
        ['base64 verifier', { ...request, codeVerifier: 'a'.repeat(43) + '/' }],
        ['space in verifier', { ...request, codeVerifier: 'a'.repeat(43) + ' ' }],
        ['trailing newline', { ...request, codeVerifier: 'a'.repeat(43) + '\n' }],
        ['unexpected token', { ...request, accessToken: 'token' }],
    ] as const) {
        void test(`rejects ${name}`, () => {
            assert.equal(complete.safeParse(malformed).success, false);
        });
    }
});

void describe('Google ID-token compatibility', () => {
    void test('preserves the old request and leaves TokenPair unchanged', () => {
        const request = { idToken: 'google-id-token' };
        assert.deepEqual(GoogleIdTokenRequest.parse(request), request);
        assert.deepEqual(TokenPair.parse(tokens), tokens);
    });

    void test('accepts the optional confirmation opt-in in the request body', () => {
        const request: GoogleIdTokenRequest = { idToken: 'google-id-token', includeAuthResult: true };
        const schema = GoogleIdTokenRequest;
        assert.deepEqual(schema.parse(request), request);
        assert.equal(schema.safeParse({ ...request, includeAuthResult: 'true' }).success, false);
    });

    // The sign-in answers with the session cookies (owner, LIB-05): the body
    // declares no credentials, and without the opt-in it is empty.
    void test('answers with no token pair, and authResult only on opt-in', () => {
        const signedIn: GoogleSignInResponse = {};
        assert.deepEqual(googleResponse.parse(signedIn), signedIn);
        for (const authResult of ['linked', 'link_mismatch'] as const) {
            const confirmed: GoogleSignInResponse = { authResult };
            assert.deepEqual(googleResponse.parse(confirmed), confirmed);
            assert.equal(TokenPair.safeParse(confirmed).success, false);
        }
        assert.equal(googleResponse.safeParse({ authResult: 'signed_in' }).success, false);
    });

    // Until api-time ships the cookie-only response, the live server still
    // sends its token pair in this body. A client reads that body through the
    // type, so it must still accept it, while declaring no token to read.
    void test('still accepts a body carrying tokens, without declaring them', () => {
        const live = JSON.parse(JSON.stringify({ ...tokens, authResult: 'linked' })) as TokenPair & {
            authResult: 'linked';
        };
        const response: GoogleSignInResponse = live;
        assert.equal(response.authResult, 'linked');
        // @ts-expect-error the type declares no access token
        void response.accessToken;
        // @ts-expect-error the type declares no refresh token
        void response.refreshToken;
        // The generated schema is strict like every other, so the server's
        // own serializer (api-time's `ZodSerializerDto`) refuses tokens here:
        // api-time stops sending them once it builds against this contract.
        assert.equal(googleResponse.safeParse(live).success, false);
        assert.equal(googleResponse.safeParse(tokens).success, false);
    });

    void test('retains link_required and email_unverified refusal codes', () => {
        for (const code of ['link_required', 'email_unverified']) {
            const refusal = { code, message: 'Sign-in refused' };
            assert.deepEqual(AuthFlowRefusal.parse(refusal), refusal);
        }
    });

    void test('provides an authenticated Google JSON link-start URL', () => {
        const response: GoogleLinkStartResponse = { url: 'https://accounts.google.com/o/oauth2/v2/auth' };
        assert.deepEqual(GoogleLinkStartResponse.parse(response), response);
    });

    void test('provides an authenticated Discord JSON link-start URL, and nothing more', () => {
        const response: DiscordLinkStartResponse = { url: 'https://discord.com/oauth2/authorize' };
        assert.deepEqual(DiscordLinkStartResponse.parse(response), response);
        assert.equal(DiscordLinkStartResponse.safeParse({ url: 'not a url' }).success, false);
        assert.equal(DiscordLinkStartResponse.safeParse({ ...response, discordId: '42' }).success, false);
    });
});
