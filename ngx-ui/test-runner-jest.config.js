const { getJestConfig } = require('@storybook/test-runner');

const base = getJestConfig();

/**
 * The test-runner's jest-haste-map scans from the repo root and trips over
 * duplicate package.json names inside transient agent worktrees
 * (`.claude/worktrees/*`). Those paths never exist in CI, but ignoring them
 * keeps local output clean and avoids any chance of a haste collision failure.
 * Anchored to <rootDir> so it only excludes worktrees *inside* the scanned
 * tree — an agent worktree (whose own absolute path contains `.claude`) can
 * still run this gate on itself.
 */
module.exports = {
    ...base,
    modulePathIgnorePatterns: [...(base.modulePathIgnorePatterns ?? []), '<rootDir>/\\.claude/'],
    // Story render + axe sweep occasionally exceeds the 5s jest default under
    // parallel load (WSL2); individual suites always pass in isolation.
    testTimeout: 30000,
    // + retry transient page-navigation flakes (see jest-retry-setup.js).
    // (absolute path: jest's <rootDir> here is the repo root, not this package)
    setupFilesAfterEnv: [
        ...(base.setupFilesAfterEnv ?? []),
        require.resolve('./.storybook/jest-retry-setup.js'),
    ],
};
