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
        emulateMedia: vi.fn(),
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

    it('renders a vrt.reducedMotion story with prefers-reduced-motion and clears it for the next story', async () => {
        vi.mocked(getStoryContext).mockResolvedValueOnce({
            parameters: { vrt: { reducedMotion: true } },
        } as unknown as Awaited<ReturnType<typeof getStoryContext>>);
        await config.preVisit!(page, context);
        expect(page.emulateMedia).toHaveBeenLastCalledWith({ reducedMotion: 'reduce' });
        await config.preVisit!(page, context);
        expect(page.emulateMedia).toHaveBeenLastCalledWith({ reducedMotion: null });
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

describe('Storybook UI scale (STORYBOOK_UI_SCALE)', () => {
    const visit = { ...context, id: 'base-thing--default' };

    /** The env is read when the config loads, so each case loads a fresh copy. */
    async function load(uiScale: string | undefined) {
        vi.resetModules();
        vi.stubEnv('STORYBOOK_VRT', '1');
        vi.stubEnv('STORYBOOK_UI_SCALE', uiScale);
        const runner = await import('@storybook/test-runner');
        const snapshot = await import('jest-image-snapshot');
        vi.mocked(runner.getStoryContext).mockResolvedValue({
            parameters: { hoverContrast: { disable: true }, textSpacing: { disable: true } },
        } as unknown as Awaited<ReturnType<typeof getStoryContext>>);
        vi.mocked(snapshot.toMatchImageSnapshot).mockClear().mockReturnValue({ pass: true, message: () => '' });
        const { default: loaded } = await import('../../.storybook/test-runner');
        return { config: loaded, toMatchImageSnapshot: vi.mocked(snapshot.toMatchImageSnapshot) };
    }

    const page = {
        evaluate: vi.fn(async (fn: (arg?: unknown) => unknown, arg?: unknown) => fn(arg)),
        viewportSize: vi.fn(() => ({ width: 1280, height: 720 })),
        setViewportSize: vi.fn(),
        emulateMedia: vi.fn(),
        locator: vi.fn(() => ({ screenshot: vi.fn(async () => new Uint8Array()) })),
    } as unknown as Page;

    beforeEach(() => {
        preview.__STORYBOOK_ADDONS_CHANNEL__ = { on: vi.fn(), emit: vi.fn() };
        vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => callback(0));
    });

    afterEach(() => {
        delete preview.__ngxUiPlayHookInstalled;
        delete preview.__ngxUiPlayFailure;
        delete preview.__ngxUiGlobalsApplied;
        delete preview.__STORYBOOK_ADDONS_CHANNEL__;
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
    });

    it.each([
        [undefined, '1', 'material-light'],
        ['1', '1', 'material-light'],
        ['1.25', '1.25', 'material-light-ui-1.25'],
    ])(
        'STORYBOOK_UI_SCALE=%s applies uiScale %s once and snapshots into %s',
        async (env, uiScale, folder) => {
            const { config: scaled, toMatchImageSnapshot } = await load(env);

            await scaled.preVisit!(page, visit);
            await scaled.preVisit!(page, visit);
            const emit = preview.__STORYBOOK_ADDONS_CHANNEL__!.emit as ReturnType<typeof vi.fn>;
            expect(emit).toHaveBeenCalledTimes(1);
            expect(emit).toHaveBeenCalledWith('updateGlobals', {
                globals: { look: 'material', mode: 'light', contrast: 'standard', uiScale },
            });

            await scaled.postVisit!(page, visit);
            expect(toMatchImageSnapshot).toHaveBeenCalledTimes(1);
            const options = toMatchImageSnapshot.mock.calls[0][1] as {
                customSnapshotsDir: string;
                customSnapshotIdentifier: string;
            };
            expect(options.customSnapshotsDir).toBe(`${process.cwd()}/.storybook/__image_snapshots__/${folder}`);
            expect(options.customSnapshotIdentifier).toBe('base-thing--default');
        },
    );

    it.each(['', 'large', '-1', '0'])('refuses STORYBOOK_UI_SCALE=%s', async env => {
        await expect(load(env)).rejects.toThrow(/STORYBOOK_UI_SCALE must be a positive number/);
    });
});
