import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
    AuthFlowRefusal,
    AuthFlowResult,
    AuthIdentity,
    AuthProviderName,
    AuthProvidersResponse,
    PendingLink,
    UnlinkIdentityConflict,
    UserPublic,
} from '../src';

const twitch: AuthIdentity = {
    provider: 'twitch',
    displayName: 'Bro',
    email: null,
    emailVerified: false,
    linkedAt: '2026-10-12T09:00:00.000Z',
};

void describe('UserPublic.identities', () => {
    const user: UserPublic = {
        id: 1,
        name: 'Bro',
        email: 'bro@example.com',
        created_at: '2026-01-01T00:00:00.000Z',
    };

    void test('stays optional, so existing fixtures still parse', () => {
        assert.deepEqual(UserPublic.parse(user), user);
    });

    void test('accepts identities alongside the Twitch link', () => {
        const google: AuthIdentity = {
            provider: 'google',
            displayName: 'Bro',
            email: 'bro@example.com',
            emailVerified: true,
            linkedAt: '2026-01-01T00:00:00.000Z',
        };
        const linked: UserPublic = {
            ...user,
            links: { twitch: { id: '42', login: 'bro', displayName: 'Bro' } },
            identities: [google, twitch],
        };
        assert.deepEqual(UserPublic.parse(linked), linked);
    });

    void test('accepts a Discord identity, with or without an email', () => {
        const discord: AuthIdentity = {
            provider: 'discord',
            displayName: 'Bro',
            email: 'bro@example.com',
            emailVerified: true,
            linkedAt: '2026-12-09T09:00:00.000Z',
        };
        assert.deepEqual(AuthIdentity.parse(discord), discord);
        const noEmail: AuthIdentity = { ...discord, email: null, emailVerified: false };
        assert.deepEqual(AuthIdentity.parse(noEmail), noEmail);
        assert.equal(AuthIdentity.safeParse({ ...discord, discordId: '80351110224678912' }).success, false);
    });

    for (const [name, identity] of [
        ['unknown provider', { ...twitch, provider: 'github' }],
        ['missing email', { ...twitch, email: undefined }],
        ['malformed email', { ...twitch, email: 'not-an-email' }],
        ['non-ISO linkedAt', { ...twitch, linkedAt: 'yesterday' }],
        ['provider user id', { ...twitch, providerId: '42' }],
    ] as const) {
        void test(`rejects an identity with ${name}`, () => {
            assert.equal(AuthIdentity.safeParse(identity).success, false);
        });
    }
});

void describe('AuthProvidersResponse', () => {
    void test('requires both providers', () => {
        assert.deepEqual(AuthProvidersResponse.parse({ google: true, twitch: false }), {
            google: true,
            twitch: false,
        });
        assert.equal(AuthProvidersResponse.safeParse({ google: true }).success, false);
    });

    void test('takes an optional Discord flag that reads as false when absent', () => {
        const legacy = AuthProvidersResponse.parse({ google: true, twitch: true });
        assert.equal('discord' in legacy, false);
        assert.equal(legacy.discord ?? false, false);
        for (const discord of [false, true]) {
            const payload = { google: true, twitch: false, discord };
            assert.deepEqual(AuthProvidersResponse.parse(payload), payload);
        }
        assert.equal(AuthProvidersResponse.safeParse({ google: true, twitch: true, discord: 'yes' }).success, false);
    });
});

void describe('PendingLink', () => {
    const pending: PendingLink = {
        provider: 'twitch',
        displayName: 'Bro',
        existingProviders: ['google'],
        emailHint: 'b•••@gmail.com',
        expiresAt: '2026-10-12T09:10:00.000Z',
    };

    void test('accepts a pending Twitch sign-in matched to a Google account', () => {
        assert.deepEqual(PendingLink.parse(pending), pending);
    });

    void test('never exposes a target user id or provider subject', () => {
        for (const field of ['targetUserId', 'providerSubject']) {
            assert.equal(PendingLink.safeParse({ ...pending, [field]: '42' }).success, false);
        }
    });

    void test('accepts a pending Discord sign-in matched to a Google and Twitch account', () => {
        const discord: PendingLink = { ...pending, provider: 'discord', existingProviders: ['google', 'twitch'] };
        assert.deepEqual(PendingLink.parse(discord), discord);
    });

    void test('rejects one with no existing provider to confirm it', () => {
        assert.equal(PendingLink.safeParse({ ...pending, existingProviders: [] }).success, false);
    });
});

void describe('UnlinkIdentityConflict', () => {
    void test('carries one of the two refusal codes', () => {
        const conflict: UnlinkIdentityConflict = {
            code: 'twitch_pokemon_away',
            message: 'a Pokémon from this Twitch account is in PMD',
        };
        assert.deepEqual(UnlinkIdentityConflict.parse(conflict), conflict);
        assert.equal(
            UnlinkIdentityConflict.safeParse({ ...conflict, code: 'twitch_already_linked' }).success,
            false,
        );
    });
});

void describe('AuthFlowRefusal', () => {
    void test('carries an ?auth= code', () => {
        const refusal: AuthFlowRefusal = {
            code: 'link_required',
            message: 'this email belongs to an account that signs in another way',
        };
        assert.deepEqual(AuthFlowRefusal.parse(refusal), refusal);
        assert.equal(AuthFlowRefusal.safeParse({ ...refusal, code: 'merged' }).success, false);
        assert.equal(AuthFlowRefusal.safeParse({ code: 'email_unverified' }).success, false);
    });
});

void describe('enum catalogues', () => {
    void test('list the providers and ?auth= codes in spec order', () => {
        assert.deepEqual(AuthProviderName.options, ['google', 'twitch', 'discord']);
        assert.deepEqual(AuthFlowResult.options, [
            'signed_in',
            'linked',
            'link_required',
            'link_mismatch',
            'denied',
            'email_unverified',
            'identity_in_use',
            'not_configured',
            'provider_unavailable',
        ]);
    });
});
