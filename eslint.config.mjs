// The kit root's Node/TypeScript ESLint config: what its framework-free
// libraries (http-contract, auth-contract) and eslint-config read from their
// workspace root. Inside singularity that is the superproject's config; once
// the kit moves to its own repository (epic 74), this file is that
// repository's own. No package.json here: the kit root is not a workspace
// package (as libs/pmd-shared).
export { default } from '../../eslint.config.mjs';
