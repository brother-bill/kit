import { vi } from 'vitest';
import { installJsdomShims } from './testing/jsdom-shims';

/**
 * Bumped per-test and per-hook timeouts.
 *
 * Why: many tests in ngx-ui spin up the Angular TestBed with CDK modules,
 * which is heavier than a plain Vitest test. The Vitest defaults (testTimeout
 * 5000, hookTimeout 10000) are fine when ngx-ui runs alone (verified: 169/169
 * pass), but they break under `npm run test:coverage` because:
 *   1. v8 coverage instrumentation adds CPU + memory overhead per call
 *   2. turbo runs ngx-ui in parallel with the other apps' test:coverage,
 *      so the host machine is contended
 *   3. CDK overlay first-load cost can blow past 5s under load, timing out
 *      specs like `lib-resizable.directive.spec` and the
 *      `day-night-toggle.component.spec` beforeEach hook.
 *
 * Bumping to 30s/30s is generous but cheap — successful tests still finish
 * in milliseconds; only the rare slow case gets the headroom it needs.
 */
vi.setConfig({
    testTimeout: 30_000,
    hookTimeout: 30_000,
});


// The jsdom gaps every consumer of this library hits (matchMedia, a
// timer-backed requestAnimationFrame, the missing Element scroll and pointer
// methods), shared with the apps through `@singularity/ngx-ui/testing`.
// This library's own suite also stubs ResizeObserver: CDK overlay
// positioning and lib-grid-calendar's virtual scrolling construct one, and
// specs that need it to report install their own fake.
installJsdomShims({ resizeObserver: true });
