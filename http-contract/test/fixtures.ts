/** A small, made-up document's settings, so the builder is tested on its own and not through api-time's. */
import { z } from 'zod';
import { buildOpenApiDocument, type DocumentOptions, type OpenApiDocument, type SecuritySchemeObject } from '../src/document';
import { defineRoute, requirementsOf } from '../src/route';

export const securitySchemes = {
    bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    cookieAuth: { type: 'apiKey', in: 'cookie', name: 'session' },
} as const satisfies Record<string, SecuritySchemeObject>;

export const requires = requirementsOf(securitySchemes);

export const ok = { 200: { description: 'ok', body: z.strictObject({ ok: z.boolean() }) } } as const;

/** A GET /x route tagged T, with `overrides` applied. */
export const route = (overrides: object) =>
    defineRoute({ operationId: 'op', method: 'get', path: '/x', tags: ['T'], summary: 's', responses: ok, ...overrides });

/** A document of `routes` with one tag, T, and the two schemes above (bearer global). */
export const build = (routes: DocumentOptions['routes'], extra: Partial<DocumentOptions> = {}): OpenApiDocument =>
    buildOpenApiDocument({
        info: { title: 'Fixture API', version: '1.0.0' },
        servers: [{ url: '/api' }],
        tags: [{ name: 'T' }],
        securitySchemes,
        security: requires('bearerAuth'),
        routes,
        ...extra,
    });
