import type { TestRunnerConfig } from '@storybook/test-runner';
import { getStoryContext, waitForPageReady } from '@storybook/test-runner';
import { toMatchImageSnapshot } from 'jest-image-snapshot';

/**
 * Theme-matrix support: the axe gate (preview.ts `a11y.test: 'error'`) only
 * checks whatever theme the story renders in — by default material/light.
 * The dark-mode contrast failures in refactor-2026-07/03-theming-contrast.md
 * were invisible to it. Setting STORYBOOK_LOOK / STORYBOOK_MODE re-renders
 * every story in that look/mode before the checks run, so CI can sweep all
 * four combinations from one Storybook build (see `test-storybook:matrix`).
 *
 * Visual regression (opt-in): STORYBOOK_VRT=1 additionally screenshots every
 * story after its checks pass and compares against the committed baseline in
 * `.storybook/__image_snapshots__` (per look/mode). Update baselines with
 * `test-storybook:vrt:update`. Pixel output depends on the rendering stack,
 * so baselines are only comparable on a matching platform/browser build —
 * treat this as a local/pinned-CI tool, not a cross-machine gate.
 */
const look = process.env['STORYBOOK_LOOK'] ?? 'material';
const mode = process.env['STORYBOOK_MODE'] ?? 'light';
const vrt = !!process.env['STORYBOOK_VRT'];

// This file executes inside the test-runner's Jest workers, where `expect`
// is a global — but it is also type-checked by the Storybook build, whose
// tsconfig has no Jest types. Declare just the surface used below.
declare const expect: {
    (value: unknown): { toMatchImageSnapshot(options: object): void };
    extend(matchers: Record<string, unknown>): void;
};

const config: TestRunnerConfig = {
    async preVisit(page) {
        await page.evaluate(
            ([lookValue, modeValue]) => {
                const channel = (
                    window as unknown as {
                        __STORYBOOK_ADDONS_CHANNEL__?: {
                            emit: (event: string, payload: unknown) => void;
                        };
                    }
                ).__STORYBOOK_ADDONS_CHANNEL__;
                channel?.emit('updateGlobals', {
                    globals: { look: lookValue, mode: modeValue },
                });
            },
            [look, mode] as const,
        );
    },

    async postVisit(page, context) {
        if (!vrt) return;
        // Stories can opt out (e.g. animated/streaming content) via
        // `parameters: { vrt: { disable: true } }`.
        const storyContext = await getStoryContext(page, context);
        if (storyContext.parameters?.['vrt']?.disable) return;

        await waitForPageReady(page);
        // Give overlay/panel play functions' final state a settled frame.
        await page.evaluate(() => new Promise(requestAnimationFrame));

        const image = await page.screenshot({ animations: 'disabled', fullPage: true });
        expect.extend({ toMatchImageSnapshot });
        expect(image).toMatchImageSnapshot({
            // cwd is libs/ngx-ui when run via the package scripts.
            customSnapshotsDir: `${process.cwd()}/.storybook/__image_snapshots__/${look}-${mode}`,
            customSnapshotIdentifier: context.id,
            // Absorb sub-pixel antialiasing drift without hiding real changes.
            failureThreshold: 0.02,
            failureThresholdType: 'percent',
        });
    },
};

export default config;
