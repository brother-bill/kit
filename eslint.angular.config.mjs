// The kit root's Angular ESLint base: what its Angular libraries (ngx-ui,
// ngx-utils, ngx-auth, ngx-sky) lint with. The base is the kit's own
// `@singularity/eslint-config` (./eslint-config/index.mjs). Inside singularity
// this file takes it through the superproject's eslint.angular-base.config.mjs,
// which adds singularity's monorepo-only blocks (the library boundary and the
// contracts barrel, scripts/eslint/) as `additionalRules`. Once the kit moves
// to its own repository (epic 74), this file is that repository's own and
// re-exports ./eslint-config/index.mjs instead.
export * from '../../eslint.angular-base.config.mjs';
export { default } from '../../eslint.angular-base.config.mjs';
