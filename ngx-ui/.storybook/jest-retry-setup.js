// Retry transient test-runner infrastructure errors ("__test is not defined",
// mid-evaluation navigations) that appear under parallel load (WSL2) and
// always recover on retry. Real failures reproduce on every attempt and
// still fail the suite.
jest.retryTimes(2);
