import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { routeRequest } from '@singularity/http-contract';
import * as contract from '../src';
import { authRoutes, getCurrentUser, logout, refreshToken, unlinkIdentity } from '../src';

void describe('authRoutes', () => {
    void test('lists every route the package exports, once, each under /auth/', () => {
        const exported = Object.values(contract as Record<string, unknown>).filter(
            value => typeof value === 'object' && value !== null && 'operationId' in value,
        );
        assert.deepEqual(new Set(exported), new Set(authRoutes));
        assert.equal(new Set(authRoutes.map(route => route.operationId)).size, authRoutes.length);
        for (const route of authRoutes) assert.match(route.path, /^\/auth\//, route.operationId);
    });
});

// The requests ngx-auth's session sends, through ngx-utils' callRoute (which
// builds them by routeRequest's rules).
void describe('the session requests', () => {
    void test('restore, refresh and logout', () => {
        assert.deepEqual(routeRequest(getCurrentUser, {}), { method: 'GET', url: '/auth/current-user', query: {}, headers: {}, body: undefined, contentType: undefined });
        assert.deepEqual(routeRequest(refreshToken, { body: {} }), { method: 'POST', url: '/auth/refresh', query: {}, headers: {}, body: {}, contentType: 'application/json' });
        assert.deepEqual(routeRequest(logout, {}), { method: 'POST', url: '/auth/logout', query: {}, headers: {}, body: undefined, contentType: undefined });
    });

    void test('unlink names the provider in the path', () => {
        assert.equal(routeRequest(unlinkIdentity, { params: { provider: 'twitch' } }).url, '/auth/identities/twitch');
    });
});
