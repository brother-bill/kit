import { vi, type Mock } from 'vitest';

// Setup executes before each spec file, while Angular's bundled consumers
// remain cached. Keep the SDK object in a shared module so re-registering
// the mock cannot detach a spec's controls from the attribution consumer.
export const posthogTestSdk: Record<
    'init' | 'identify' | 'reset' | 'capture' | 'opt_out_capturing' | 'get_distinct_id', Mock
> = {
    init: vi.fn(), identify: vi.fn(), reset: vi.fn(), capture: vi.fn(),
    opt_out_capturing: vi.fn(), get_distinct_id: vi.fn(() => 'anonymous'),
};
