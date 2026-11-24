import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
    CliLoginDecisionRequest,
    CliLoginStartRequest,
    CliLoginStartResponse,
    CliLoginTokenError,
    CliLoginTokenErrorCode,
} from '../src';

// What `fleet login` (scripts/fleet.mjs) sends and reads.
void describe('CLI login (device grant)', () => {
    const start: CliLoginStartRequest = { client: 'fleet-cli', hostname: 'brobot-mc1' };

    void test('accepts the start fleet login sends, and only a known client', () => {
        assert.deepEqual(CliLoginStartRequest.parse(start), start);
        for (const malformed of [
            { ...start, client: 'other-cli' },
            { ...start, hostname: '' },
            { ...start, hostname: 'h'.repeat(256) },
            { client: 'fleet-cli' },
            { ...start, extra: true },
        ]) {
            assert.equal(CliLoginStartRequest.safeParse(malformed).success, false, JSON.stringify(malformed));
        }
    });

    void test('a start response carries every field the CLI reads', () => {
        const response: CliLoginStartResponse = {
            deviceCode: 'a'.repeat(43),
            userCode: 'BCDF-GHJK',
            verificationUri: 'https://tahatime.com/admin/cli-login',
            verificationUriComplete: 'https://tahatime.com/admin/cli-login?code=BCDF-GHJK',
            interval: 5,
            expiresIn: 600,
        };
        assert.deepEqual(CliLoginStartResponse.parse(response), response);
        const { verificationUriComplete: _, ...partial } = response;
        assert.equal(CliLoginStartResponse.safeParse(partial).success, false);
    });

    void test('the token error codes are the four RFC 8628 names fleet login handles', () => {
        assert.deepEqual(CliLoginTokenErrorCode.options, [
            'authorization_pending',
            'slow_down',
            'access_denied',
            'expired_token',
        ]);
        const error: CliLoginTokenError = { code: 'slow_down', message: 'Polled too fast' };
        assert.equal(CliLoginTokenError.safeParse(error).success, true);
    });

    void test('a decision names only the user code', () => {
        const decision: CliLoginDecisionRequest = { userCode: 'bcdf ghjk' };
        assert.deepEqual(CliLoginDecisionRequest.parse(decision), decision);
        assert.equal(CliLoginDecisionRequest.safeParse({ ...decision, userId: 2 }).success, false);
    });
});
