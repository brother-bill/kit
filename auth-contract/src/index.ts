/**
 * @singularity/auth-contract: api-time's auth routes (`/auth/*`) as
 * http-contract route definitions, the components they reach, and api-time's
 * error body. Framework-free: zod (a peer) and @singularity/http-contract,
 * nothing else, so a client calls these routes without loading
 * @singularity/contracts (ngx-auth, through ngx-utils' `callRoute`).
 * libs/contracts re-exports every object, so api-time's document is
 * unchanged by where they live (README.md).
 */
export * from './error-response';
export * from './schemas';
export * from './routes';
