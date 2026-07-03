import type { TestRunnerConfig } from '@storybook/test-runner';

/**
 * Theme-matrix support: the axe gate (preview.ts `a11y.test: 'error'`) only
 * checks whatever theme the story renders in — by default material/light.
 * The dark-mode contrast failures in refactor-2026-07/03-theming-contrast.md
 * were invisible to it. Setting STORYBOOK_LOOK / STORYBOOK_MODE re-renders
 * every story in that look/mode before the checks run, so CI can sweep all
 * four combinations from one Storybook build (see `test-storybook:matrix`).
 */
const look = process.env['STORYBOOK_LOOK'] ?? 'material';
const mode = process.env['STORYBOOK_MODE'] ?? 'light';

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
};

export default config;
