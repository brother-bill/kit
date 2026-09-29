// Retry transient test-runner infrastructure errors ("__test is not defined",
// mid-evaluation navigations) that appear under parallel load (WSL2) and
// always recover on retry. Real failures reproduce on every attempt and
// still fail the suite.
//
// logErrorsBeforeRetry: a failure that a retry turns green is still printed.
// Without it the retries were silent, and the reload that eventually broke
// VRT (see applyGlobalsOnce in test-runner.ts) had been showing up as
// passed-on-retry a11y failures, where a story's axe report described the
// previous story's DOM.
jest.retryTimes(2, { logErrorsBeforeRetry: true });
