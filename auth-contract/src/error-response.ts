/**
 * api-time's error body, the one every route answers a refusal with.
 * Converted from openapi/schemas/common.yaml by scripts/yaml-to-zod
 * (one-time conversion) in libs/contracts, and held here since the auth
 * routes, the first api-time routes outside libs/contracts, answer with it.
 * libs/contracts re-exports these very objects (src/http/common/schemas.ts),
 * so api-time's document still has one `ErrorResponse` component.
 */
import { doc } from '@singularity/http-contract';
import { z } from 'zod';

export const ValidationError = z.strictObject({
    path: z.string().meta({ description: 'Field path that failed validation', example: 'email' }),
    code: z.string().optional().meta({ description: 'Error code', example: 'invalid_string' }),
    message: z.string().meta({ description: 'Validation error message', example: 'Invalid email format' }),
    expected: z.string().optional().meta({ description: 'Expected type or value' }),
    received: z.string().optional().meta({ description: 'Received type or value' }),
});
export type ValidationError = z.infer<typeof ValidationError>;

/**
 * What api-time's global exception filter (SentryExceptionFilter) adds to the
 * body of every HttpException it answers: the handler's own body, then
 * `statusCode`, `timestamp` and `path`. A request validation failure is the
 * exception: `{ statusCode, message, errors }`, no timestamp or path. Spread
 * into an error component whose body a handler builds (\`{ code, ... }\`), so
 * the component describes the wire, not only the handler's half of it.
 */
export const errorEnvelope = {
    timestamp: z.iso.datetime({ offset: true }).optional().meta({ description: 'When the error was answered. Sent with every error but a request validation failure.' }),
    path: z.string().optional().meta({ description: 'The request path, with credentials in it redacted. Sent with every error but a request validation failure.' }),
};

export const ErrorResponse = z.looseObject({
    statusCode: z.int().meta({ description: 'HTTP status code', example: 400 }),
    message: z.string().meta({ description: 'Error message', example: 'Validation failed' }),
    error: z.string().optional().meta({ description: 'Error type', example: 'Bad Request' }),
    code: z.string().optional().meta({ description: doc`
        A stable, machine-readable reason, where the route names one
        (\`admin_origin_not_allowed\`, \`identity_in_use\`, ...); branch on
        this, never on \`message\`.
    ` }),
    errors: z.array(ValidationError).optional().meta({ description: 'Validation errors (if applicable)' }),
    ...errorEnvelope,
}).meta({ description: doc`
    The body of every error api-time's global exception filter answers: a
    request validation failure as \`{ statusCode, message, errors }\`, every
    other refusal as the handler's body plus \`statusCode\`, \`timestamp\` and
    \`path\`. Open: a refusal may carry context of its own beside \`code\`
    (the \`reasons\` a refused grant lists, the \`blockedBy\` of an action
    that cannot be undone), which the route's description names.
` });
export type ErrorResponse = z.infer<typeof ErrorResponse>;
