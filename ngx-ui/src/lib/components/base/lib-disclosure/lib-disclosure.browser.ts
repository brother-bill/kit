import type { TestRunnerConfig } from '@storybook/test-runner';

/**
 * Call from the shared Storybook runner's preVisit, after its normal setup.
 * Native summary activation requires trusted browser input: userEvent's
 * keyboard default-action emulation does not cover details/summary.
 */
export const prepareDisclosureKeyboard: NonNullable<TestRunnerConfig['preVisit']> = async (
    page,
    context,
) => {
    if (context.id !== 'base-disclosure--keyboard-operation') return;

    // The shared runner disables retries for every story.
    const installed = await page.evaluate(
        () => '__ngxUiDisclosureActivate' in window,
    );
    if (installed) return;

    await page.exposeBinding('__ngxUiDisclosureActivate', async (_source, activation: unknown) => {
        if (activation === 'pointer') {
            await page.locator('#storybook-root details > summary').click();
        } else if (activation === 'Enter' || activation === 'Space') {
            // End in the original keyboard-only resting paint for VRT.
            await page.mouse.move(0, 0);
            await page.keyboard.press(activation);
        } else {
            throw new Error(`Unsupported disclosure activation: ${String(activation)}`);
        }
    });
};
