const { getJestConfig } = require('@storybook/test-runner');

const base = getJestConfig();

/**
 * The test-runner's jest-haste-map scans from the repo root and trips over
 * duplicate package.json names inside transient agent worktrees
 * (`.claude/worktrees/*`). Those paths never exist in CI, but ignoring them
 * keeps local output clean and avoids any chance of a haste collision failure.
 */
module.exports = {
    ...base,
    modulePathIgnorePatterns: [...(base.modulePathIgnorePatterns ?? []), '/\\.claude/'],
};
