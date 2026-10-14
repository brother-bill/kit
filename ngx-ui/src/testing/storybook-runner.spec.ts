import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { TestRunnerConfig } from '@storybook/test-runner';
import { getStoryContext, waitForPageReady } from '@storybook/test-runner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import config from '../../.storybook/test-runner';

vi.mock('@storybook/test-runner', () => ({
    getStoryContext: vi.fn(),
    waitForPageReady: vi.fn(),
}));
vi.mock('jest-image-snapshot', () => ({ toMatchImageSnapshot: vi.fn() }));

type Page = Parameters<NonNullable<TestRunnerConfig['postVisit']>>[0];
type Context = Parameters<NonNullable<TestRunnerConfig['postVisit']>>[1];
type PreviewWindow = Window & {
    __ngxUiPlayHookInstalled?: boolean;
    __ngxUiPlayFailure?: string | null;
    __ngxUiGlobalsApplied?: boolean;
    __STORYBOOK_ADDONS_CHANNEL__?: {
        on: (event: string, listener: (error: unknown) => void) => void;
        emit: ReturnType<typeof vi.fn>;
    };
};

const preview = window as unknown as PreviewWindow;
const context: Context = { id: 'unflagged--story', title: 'Unflagged', name: 'Story' };

describe('Storybook failure gate', () => {
    const listeners = new Map<string, (error: unknown) => void>();
    const evaluate = vi.fn(async (fn: (arg?: unknown) => unknown, arg?: unknown) => fn(arg));
    const page = {
        evaluate,
        viewportSize: vi.fn(() => ({ width: 1280, height: 720 })),
        setViewportSize: vi.fn(),
    } as unknown as Page;

    beforeEach(() => {
        vi.clearAllMocks();
        listeners.clear();
        preview.__STORYBOOK_ADDONS_CHANNEL__ = {
            on: (event, listener) => listeners.set(event, listener),
            emit: vi.fn(),
        };
        vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => callback(0));
        vi.mocked(getStoryContext).mockResolvedValue({
            parameters: { hoverContrast: { disable: true }, textSpacing: { disable: true }, vrt: { disable: true } },
        } as unknown as Awaited<ReturnType<typeof getStoryContext>>);
    });

    afterEach(() => {
        delete preview.__ngxUiPlayHookInstalled;
        delete preview.__ngxUiPlayFailure;
        delete preview.__ngxUiGlobalsApplied;
        delete preview.__STORYBOOK_ADDONS_CHANNEL__;
        vi.unstubAllGlobals();
    });

    it.each(['playFunctionThrewException', 'storyThrewException'])(
        'rejects an unflagged story on %s before further checks',
        async event => {
            await config.preVisit!(page, context);
            listeners.get(event)!(new Error('deliberate assertion failure'));

            await expect(config.postVisit!(page, context)).rejects.toThrow(
                /Play\/render failed in unflagged--story:[\s\S]*deliberate assertion failure/,
            );
            expect(waitForPageReady).not.toHaveBeenCalled();
        },
    );

    it('allows a clean visit and resets the previous visit failure without reinstalling hooks or globals', async () => {
        await config.preVisit!(page, context);
        listeners.get('playFunctionThrewException')!('previous story failure');
        await config.preVisit!(page, context);

        await expect(config.postVisit!(page, context)).resolves.toBeUndefined();
        expect(listeners.size).toBe(2);
        expect(preview.__STORYBOOK_ADDONS_CHANNEL__!.emit).toHaveBeenCalledTimes(1);
        expect(waitForPageReady).toHaveBeenCalledWith(page);
    });

    it('applies the story viewport before rendering and restores the original size for the next story', async () => {
        vi.mocked(getStoryContext).mockResolvedValueOnce({
            storyGlobals: { viewport: { value: 'desktop1080', isRotated: false } },
            parameters: { viewport: { options: { desktop1080: { styles: { width: '1920px', height: '1080px' } } } } },
        } as unknown as Awaited<ReturnType<typeof getStoryContext>>);
        await config.preVisit!(page, context);
        expect(page.setViewportSize).toHaveBeenLastCalledWith({ width: 1920, height: 1080 });
        await config.preVisit!(page, context);
        expect(page.setViewportSize).toHaveBeenLastCalledWith({ width: 1280, height: 720 });
    });

    it.each(['accessibility violation', 'original runner error'])(
        'preserves %s without reading the page or replacing the failure',
        async message => {
            const original = new Error(message);
            // Mirror the runner: it rethrows its original error after postVisit.
            const runnerVisit = async () => {
                await config.postVisit!(page, { ...context, hasFailure: true });
                throw original;
            };

            await expect(runnerVisit()).rejects.toBe(original);
            expect(evaluate).not.toHaveBeenCalled();
            expect(getStoryContext).not.toHaveBeenCalled();
            expect(waitForPageReady).not.toHaveBeenCalled();
        },
    );

    it('registers no blanket retry that could turn a failed assertion or axe report green on storyUnchanged', () => {
        const packageRoot = join(__dirname, '../..');
        const source = readFileSync(join(packageRoot, 'test-runner-jest.config.js'), 'utf8');
        const inheritedSetup = ['runner-setup.js'];
        const base = { setupFilesAfterEnv: inheritedSetup };
        const module = { exports: {} as { setupFilesAfterEnv?: string[] } };
        const require = vi.fn((id: string) => {
            if (id !== '@storybook/test-runner') throw new Error(`Unexpected setup dependency: ${id}`);
            return { getJestConfig: () => base };
        });
        const jest = { retryTimes: vi.fn() };

        // Evaluate the actual CommonJS config with runner/Jest doubles, never Chromium.
        new Function('require', 'module', 'process', 'jest', source)(require, module, { getuid: () => 1000 }, jest);

        expect(module.exports.setupFilesAfterEnv).toEqual(inheritedSetup);
        expect(require).toHaveBeenCalledTimes(1);
        expect(jest.retryTimes).not.toHaveBeenCalled();
        expect(existsSync(join(packageRoot, '.storybook/jest-retry-setup.js'))).toBe(false);
    });
});
