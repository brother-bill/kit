import type { TestRunnerConfig } from '@storybook/test-runner';
import { getStoryContext, waitForPageReady } from '@storybook/test-runner';
import { toMatchImageSnapshot } from 'jest-image-snapshot';
import { prepareDisclosureKeyboard } from '../src/lib/components/base/lib-disclosure/lib-disclosure.browser.ts';

/** Playwright's Page, without depending on playwright directly (pnpm strict). */
type Page = Parameters<NonNullable<TestRunnerConfig['postVisit']>>[0];

/**
 * Theme-matrix support: the axe gate (preview.ts `a11y.test: 'error'`) only
 * checks whatever theme the story renders in — by default material/light.
 * The dark-mode contrast failures in refactor-2026-07/03-theming-contrast.md
 * were invisible to it. Setting STORYBOOK_LOOK / STORYBOOK_MODE re-renders
 * every story in that look/mode before the checks run, so CI can sweep all
 * four combinations from one Storybook build (see `test-storybook:matrix`).
 *
 * Hover-state contrast sweep (always on): axe only evaluates the DOM as
 * painted at check time — nobody is hovering during its pass, so `:hover`
 * styles are invisible to it, and the theme generator only validates
 * *designed* token pairs, not pairs that emerge from CSS specificity (the
 * refactor-2026-07 calendar bug: `:hover` out-ranked `.is-selected`, putting
 * on-primary text over the neutral hover surface). After each story's checks,
 * every visible interactive element is hovered and its text re-checked
 * against WCAG AA using the actually-painted colors. Stories can opt out via
 * `parameters: { hoverContrast: { disable: true } }`.
 *
 * Contrast holding is not the same claim as "hover did something" — a
 * treatment that no-ops (background swaps to a token that happens to equal
 * whatever is already painted) passes the contrast check trivially, because
 * nothing visible changed. Stories that need the stronger claim opt in with
 * `parameters: { hoverContrast: { requireChange: true } }`, which additionally
 * diffs each hovered element's own background plus its `::before`/`::after`
 * background+opacity before vs after a real (Playwright, not `userEvent`)
 * hover and fails if they're identical.
 *
 * Neither of the above catches a hover treatment that changes color but
 * happens to change it *to* whatever the surrounding surface already is (the
 * `lib-expansion-panel` dialog-blend bug) — the element's own paint is
 * different from its resting state, so `requireChange` is satisfied, and if
 * no text sits directly on it `checkHoveredElementContrast` never looks at it.
 * `parameters: { hoverContrast: { requireDistinctFromAncestor: true } }` adds
 * that check: composite the hovered element's own background/state-layer and
 * compare it to its nearest ancestor's resolved background, failing if equal.
 *
 * Visual regression (opt-in): STORYBOOK_VRT=1 additionally screenshots every
 * story after its checks pass and compares against the committed baseline in
 * `.storybook/__image_snapshots__` (one set per look/mode/UI scale, below).
 * Pixel output depends on the rendering stack, so baselines are only
 * comparable on a matching platform/browser build. The committed baselines are canonical for ONE
 * stack — node:22-bookworm + playwright's chromium deps + the lockfile-
 * pinned Chromium, i.e. the fleet-agent container (which runs this natively)
 * and .github/workflows/vrt.yml (which reconstructs it). On any other
 * machine, run/update through scripts/vrt-in-container.sh; a bare-metal
 * `test-storybook:vrt` will report font-rasterization noise, not drift.
 *
 * UI scale: STORYBOOK_UI_SCALE (default 1) sets the preview's `uiScale`
 * global, i.e. `--lib-ui-scale` on `<html>`, for every story. Scale 1 writes
 * to the `${look}-${mode}` baseline set, any other scale to
 * `${look}-${mode}-ui-${scale}`, so `test-storybook:vrt` can sweep 1 and 1.25
 * from one Storybook build and each scale is held to its own baselines.
 *
 * Reduced motion: a story that animates forever (the coach mark's pulse)
 * sets `parameters: { vrt: { reducedMotion: true } }` and is rendered with
 * `prefers-reduced-motion: reduce`, so the motion tokens stop the loop and
 * its baseline is the resting frame. It is the real media query, not a
 * class, so the story is also checked in the state reduced-motion users get.
 */
const look = process.env['STORYBOOK_LOOK'] ?? 'material';
const mode = process.env['STORYBOOK_MODE'] ?? 'light';
const contrast = process.env['STORYBOOK_CONTRAST'] ?? 'standard';
// `??`, not `||`: an empty value is a broken caller (a shell that expanded
// `$scale` too early), and treating it as 1 would run scale 1 twice, green.
const uiScale = process.env['STORYBOOK_UI_SCALE'] ?? '1';
if (!/^\d+(\.\d+)?$/.test(uiScale) || Number(uiScale) <= 0) {
    throw new Error(`STORYBOOK_UI_SCALE must be a positive number, got ${JSON.stringify(uiScale)}`);
}
/** Where a failure happened, in its messages. */
const matrix = `${look}/${mode}${Number(uiScale) === 1 ? '' : ` at UI scale ${uiScale}`}`;
/** The baseline set this run reads and writes. */
const snapshotSet = Number(uiScale) === 1 ? `${look}-${mode}` : `${look}-${mode}-ui-${uiScale}`;
const vrt = !!process.env['STORYBOOK_VRT'];
const textSpacing = !!process.env['STORYBOOK_TEXT_SPACING'];

// This file executes inside the test-runner's Jest workers, where `expect`
// is a global — but it is also type-checked by the Storybook build, whose
// tsconfig has no Jest types. Declare just the surface used below.
declare const expect: {
    (value: unknown): { toMatchImageSnapshot(options: object): void };
    extend(matchers: Record<string, unknown>): void;
};

/** Interactive elements whose hover state gets a contrast check. */
const HOVER_TARGETS = [
    'button',
    '[href]',
    'input',
    'select',
    'summary',
    '[role="option"]',
    '[role="gridcell"]',
    '[role="tab"]',
    '[role="menuitem"]',
    '[role="menuitemcheckbox"]',
    '[role="menuitemradio"]',
    '[role="treeitem"]',
    '[role="switch"]',
    '[role="button"]',
].join(', ');

/** Cap per story so pathological grids don't blow up the runtime. */
const MAX_HOVER_CHECKS = 25;

/**
 * Runs inside the browser against the currently-hovered element: finds its
 * text nodes and checks each against the effective solid background — the
 * topmost non-transparent layer among the element chain's `::after`,
 * `::before` and own background (matching how negative-z pseudos paint above
 * their element's background), composited up the ancestor chain.
 * Returns failure descriptions, or null. Bails (returns null) on non-solid
 * backgrounds (images/gradients) rather than guessing.
 */
function checkHoveredElementContrast(el: Element): string | null {
    type Rgba = { r: number; g: number; b: number; a: number };
    // Computed colors are not always rgb()/rgba() — color-mix() values
    // serialize as `color(srgb …)` — so parse by rasterizing to a canvas,
    // which accepts every CSS color form.
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const parse = (value: string): Rgba | null => {
        if (!ctx || !value || value === 'transparent') return null;
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = '#000';
        ctx.fillStyle = value; // invalid values leave the previous fillStyle
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
        return { r, g, b, a: a / 255 };
    };
    const composite = (top: Rgba, bottom: Rgba): Rgba => ({
        r: top.r * top.a + bottom.r * (1 - top.a),
        g: top.g * top.a + bottom.g * (1 - top.a),
        b: top.b * top.a + bottom.b * (1 - top.a),
        a: 1,
    });
    const luminance = ({ r, g, b }: Rgba): number => {
        const channel = (v: number) => {
            const s = v / 255;
            return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
        };
        return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    };
    const contrast = (a: Rgba, b: Rgba): number => {
        const l1 = luminance(a);
        const l2 = luminance(b);
        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };

    /** Solid background layers painted on `node`, topmost first. */
    const nodeLayers = (node: Element): Rgba[] | 'bail' => {
        const layers: Rgba[] = [];
        for (const pseudo of ['::after', '::before', undefined] as const) {
            const cs = getComputedStyle(node, pseudo);
            if (pseudo && (cs.content === 'none' || cs.display === 'none')) continue;
            if (cs.backgroundImage && cs.backgroundImage !== 'none') return 'bail';
            const c = parse(cs.backgroundColor);
            if (!c || c.a === 0) continue;
            // State-layer pseudos (lib-btn et al) carry an opaque background
            // faded by `opacity` — fold it into the layer's effective alpha.
            const opacity = pseudo ? parseFloat(cs.opacity) : 1;
            if (opacity === 0) continue;
            // Decorative slivers (tab underlines etc.) don't sit behind the
            // text — skip pseudo boxes thinner than a text line.
            if (pseudo) {
                const h = parseFloat(cs.height);
                const w = parseFloat(cs.width);
                if ((!Number.isNaN(h) && h < 10) || (!Number.isNaN(w) && w < 10)) continue;
            }
            layers.push({ ...c, a: c.a * opacity });
        }
        return layers;
    };

    // Collect up to 3 distinct text-bearing elements inside the target.
    const textParents: Element[] = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
        const text = walker.currentNode.textContent;
        const parent = walker.currentNode.parentElement;
        if (!text || !text.trim() || !parent) continue;
        // Skip visually-hidden text (.sr-only / cdk-visually-hidden clip
        // boxes, collapsed elements) — contrast only applies to visible text.
        const rect = parent.getBoundingClientRect();
        const pcs = getComputedStyle(parent);
        if (rect.width < 2 || rect.height < 2) continue;
        if (pcs.visibility === 'hidden' || parseFloat(pcs.opacity) === 0) continue;
        if (!textParents.includes(parent)) textParents.push(parent);
        if (textParents.length >= 3) break;
    }
    if (textParents.length === 0) return null;

    const failures: string[] = [];
    for (const textParent of textParents) {
        const cs = getComputedStyle(textParent);
        const color = parse(cs.color);
        if (!color) continue;

        // Stack the background layers from the text outward.
        const stack: Rgba[] = [];
        let node: Element | null = textParent;
        let opaque = false;
        let bailed = false;
        while (node) {
            const layers = nodeLayers(node);
            if (layers === 'bail') {
                bailed = true;
                break;
            }
            for (const layer of layers) {
                stack.push(layer);
                if (layer.a >= 1) {
                    opaque = true;
                    break;
                }
            }
            if (opaque) break;
            node = node.parentElement;
        }
        if (bailed) continue;

        let background: Rgba = { r: 255, g: 255, b: 255, a: 1 };
        for (let i = stack.length - 1; i >= 0; i--) {
            background = composite(stack[i], background);
        }
        const foreground = color.a < 1 ? composite(color, background) : color;

        const size = parseFloat(cs.fontSize);
        const weight = parseInt(cs.fontWeight, 10) || 400;
        const isLargeText = size >= 24 || (size >= 18.66 && weight >= 700);
        const minimum = isLargeText ? 3 : 4.5;
        const ratio = contrast(foreground, background);
        if (ratio < minimum) {
            const label = (textParent.textContent ?? '').trim().slice(0, 40);
            failures.push(
                `"${label}" — ${ratio.toFixed(2)}:1 (needs ${minimum}:1); ` +
                    `color ${cs.color} on composited rgb(${Math.round(background.r)}, ` +
                    `${Math.round(background.g)}, ${Math.round(background.b)})`,
            );
        }
    }
    return failures.length > 0 ? failures.join(' | ') : null;
}

/**
 * Serializes the paint-relevant hover-affecting properties of an element and
 * its `::before`/`::after` pseudos, so a caller can diff a real, resting-state
 * capture against a real, hovered-state capture and confirm the interaction
 * actually painted something — not just that whatever is visible still has
 * adequate contrast (which a hover treatment that silently no-ops would also
 * pass, e.g. `lib-expansion-panel`'s header blending into a CDK dialog's
 * background because its hover token happened to equal the dialog's own).
 */
function hoverPaintSignature(el: Element): string {
    const own = getComputedStyle(el);
    const before = getComputedStyle(el, '::before');
    const after = getComputedStyle(el, '::after');
    return JSON.stringify([
        own.backgroundColor,
        own.boxShadow,
        before.backgroundColor,
        before.opacity,
        after.backgroundColor,
        after.opacity,
    ]);
}

/**
 * Runs inside the browser against the currently-hovered element: computes its
 * own effective paint color (own background, with any `::before`/`::after`
 * state-layer overlay composited on top) and compares it against EVERY
 * ancestor's own resolved background, not just the nearest one — a nearer
 * ancestor's own (different) background does not shield a match further up:
 * `lib-expansion-panel`'s own background (`--ui-surface-container`) sits
 * between the header and a CDK dialog's background
 * (`--ui-surface-container-high`, `styles/_components.scss`), so the header's
 * old hover swap to that same `-high` token matched the dialog two levels up,
 * not its immediate parent — checking only the nearest ancestor missed it
 * entirely. Equal colors at ANY depth is the reported "dissolves into the
 * section behind it" bug: the control's boundary vanishes into a surface
 * behind it on hover instead of standing out. Returns a failure description,
 * or null.
 */
function checkHoverBlendsIntoAncestor(el: Element): string | null {
    type Rgba = { r: number; g: number; b: number; a: number };
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const parse = (value: string): Rgba | null => {
        if (!ctx || !value || value === 'transparent') return null;
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = '#000';
        ctx.fillStyle = value; // invalid values leave the previous fillStyle
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
        return { r, g, b, a: a / 255 };
    };
    const composite = (top: Rgba, bottom: Rgba): Rgba => ({
        r: top.r * top.a + bottom.r * (1 - top.a),
        g: top.g * top.a + bottom.g * (1 - top.a),
        b: top.b * top.a + bottom.b * (1 - top.a),
        a: 1,
    });
    const round = (c: Rgba): string =>
        `${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)}`;

    let own: Rgba = { r: 255, g: 255, b: 255, a: 1 };
    const ownBg = parse(getComputedStyle(el).backgroundColor);
    if (ownBg) own = composite(ownBg, own);
    for (const pseudo of ['::before', '::after'] as const) {
        const cs = getComputedStyle(el, pseudo);
        if (cs.content === 'none' || cs.display === 'none') continue;
        const c = parse(cs.backgroundColor);
        if (!c) continue;
        const opacity = parseFloat(cs.opacity);
        if (!opacity) continue;
        own = composite({ ...c, a: c.a * opacity }, own);
    }

    // Every ancestor with its own resolved (non-transparent) background, all
    // the way to the document root — not just the nearest one.
    let ancestor = el.parentElement;
    while (ancestor) {
        const bg = parse(getComputedStyle(ancestor).backgroundColor);
        if (bg && bg.a > 0) {
            const ancestorColor = composite(bg, { r: 255, g: 255, b: 255, a: 1 });
            if (round(own) === round(ancestorColor)) {
                return (
                    `Hovered <${el.tagName.toLowerCase()}> paints rgb(${round(own)}), identical ` +
                    `to ancestor <${ancestor.tagName.toLowerCase()}>'s background — it visually ` +
                    `dissolves into the surface behind it instead of standing out`
                );
            }
        }
        ancestor = ancestor.parentElement;
    }
    return null;
}

async function sweepHoverContrast(
    page: Page,
    storyId: string,
    requireChange = false,
    requireDistinctFromAncestor = false,
): Promise<void> {
    // Freeze transitions/animations so hover styles are fully applied the
    // moment we read computed values (several components transition
    // background-color for ~150ms).
    await page.evaluate(() => {
        const style = document.createElement('style');
        style.id = '__hover-contrast-freeze';
        style.textContent =
            '*, *::before, *::after { transition: none !important; animation: none !important; }';
        document.head.appendChild(style);
    });

    try {
        const handles = await page.$$(HOVER_TARGETS);
        const failures: string[] = [];
        let checked = 0;
        for (const handle of handles) {
            if (checked >= MAX_HOVER_CHECKS) break;
            const skip = await handle
                .evaluate(
                    el =>
                        !(el instanceof HTMLElement) ||
                        el.matches('[disabled], [aria-disabled="true"]') ||
                        el.closest('[aria-hidden="true"]') !== null,
                )
                .catch(() => true);
            if (skip || !(await handle.isVisible().catch(() => false))) continue;
            const restSignature = requireChange
                ? await handle.evaluate(hoverPaintSignature).catch(() => null)
                : null;
            try {
                // force: hover whatever is at the element's position — if it's
                // covered, the check degrades to a resting-state re-check.
                await handle.hover({ force: true, timeout: 1000 });
            } catch {
                continue;
            }
            checked++;
            const failure = await handle.evaluate(checkHoveredElementContrast).catch(() => null);
            if (failure) failures.push(failure);

            if (requireDistinctFromAncestor) {
                const blend = await handle.evaluate(checkHoverBlendsIntoAncestor).catch(() => null);
                if (blend) failures.push(`${blend} (${storyId}, ${matrix})`);
            }

            if (restSignature !== null) {
                const hoverSignature = await handle.evaluate(hoverPaintSignature).catch(() => null);
                if (hoverSignature !== null && hoverSignature === restSignature) {
                    const label = await handle
                        .evaluate(el => el.outerHTML.slice(0, 80))
                        .catch(() => '<element>');
                    failures.push(
                        `No visible hover change for ${label} in ${storyId} (${matrix}) — ` +
                            `background/state-layer identical before and after a real hover`,
                    );
                }
            }
        }
        if (failures.length > 0) {
            throw new Error(
                `Hover-state WCAG contrast failures in ${storyId} (${matrix}):\n  - ` +
                    failures.join('\n  - '),
            );
        }
    } finally {
        await page
            .evaluate(() => document.getElementById('__hover-contrast-freeze')?.remove())
            .catch(() => undefined);
        // Park the pointer so later checks/screenshots see no hover state.
        await page.mouse.move(0, 0).catch(() => undefined);
    }
}

/**
 * WCAG 1.4.12 Text Spacing probe (opt-in via STORYBOOK_TEXT_SPACING=1):
 * users may force line-height 1.5×, paragraph spacing 2×, letter spacing
 * 0.12em and word spacing 0.16em with "no loss of content or functionality".
 * Our tracking tokens are aesthetic defaults, so components must tolerate
 * these overrides. The probe applies the SC's exact override values, then
 * flags any text-bearing element that becomes silently clipped — hidden
 * overflow cutting text off with no ellipsis affordance. Stories can opt
 * out via `parameters: { textSpacing: { disable: true } }`.
 */
async function sweepTextSpacing(page: Page, storyId: string): Promise<void> {
    await page.evaluate(() => {
        const style = document.createElement('style');
        style.id = '__text-spacing-probe';
        style.textContent =
            '* { line-height: 1.5 !important; letter-spacing: 0.12em !important;' +
            ' word-spacing: 0.16em !important; }' +
            ' p { margin-bottom: 2em !important; }';
        document.head.appendChild(style);
    });

    try {
        // Two frames: one for style recalc, one for any ResizeObserver work.
        await page.evaluate(
            () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))),
        );
        const failures = await page.evaluate(() => {
            const results: string[] = [];
            const root = document.getElementById('storybook-root') ?? document.body;
            const all = root.querySelectorAll('*');
            for (const el of all) {
                if (results.length >= 10) break;
                if (!(el instanceof HTMLElement)) continue;
                // Only elements that directly contain visible text.
                const hasText = Array.from(el.childNodes).some(
                    n => n.nodeType === Node.TEXT_NODE && n.textContent?.trim(),
                );
                if (!hasText) continue;
                const cs = getComputedStyle(el);
                if (cs.visibility === 'hidden' || cs.display === 'none') continue;
                // .sr-only-style clip boxes clip by design.
                if (el.getBoundingClientRect().width < 2) continue;
                const clipsX = ['hidden', 'clip'].includes(cs.overflowX);
                const clipsY = ['hidden', 'clip'].includes(cs.overflowY);
                const clippedX = clipsX && el.scrollWidth > el.clientWidth + 1;
                const clippedY = clipsY && el.scrollHeight > el.clientHeight + 1;
                // Ellipsis is a visible truncation affordance, not silent loss.
                const hasEllipsis = cs.textOverflow === 'ellipsis';
                // So is -webkit-line-clamp: it draws its own "…" after the
                // last clamped line, and scrollHeight > clientHeight is how a
                // working clamp always measures, spacing overrides or not.
                const lineClamp = cs.getPropertyValue('-webkit-line-clamp');
                const hasLineClamp = lineClamp !== '' && lineClamp !== 'none';
                if ((clippedX && !hasEllipsis) || (clippedY && !hasLineClamp)) {
                    const label = (el.textContent ?? '').trim().slice(0, 40);
                    const tag = el.tagName.toLowerCase();
                    const cls = el.className
                        ? `.${String(el.className).split(/\s+/).slice(0, 2).join('.')}`
                        : '';
                    results.push(
                        `<${tag}${cls}> "${label}" — text clipped ` +
                            `(${el.scrollWidth}×${el.scrollHeight} in ${el.clientWidth}×${el.clientHeight})`,
                    );
                }
            }
            return results;
        });
        if (failures.length > 0) {
            throw new Error(
                `WCAG 1.4.12 text-spacing failures in ${storyId} (${matrix}):\n  - ` +
                    failures.join('\n  - '),
            );
        }
    } finally {
        await page
            .evaluate(() => document.getElementById('__text-spacing-probe')?.remove())
            .catch(() => undefined);
    }
}

/**
 * The preview emits play/render exceptions even when `storyFinished` reports
 * success to the test-runner. Capture both events so every story's assertions
 * fail the gate, before screenshots or other checks run. Jest retries must stay
 * disabled: revisiting the current story can return `storyUnchanged` without
 * replaying interactions or evaluating a fresh accessibility report.
 */
function installPlayFailureListener(): void {
    const w = window as unknown as {
        __ngxUiPlayHookInstalled?: boolean;
        __ngxUiPlayFailure?: string | null;
        __STORYBOOK_ADDONS_CHANNEL__?: {
            on: (event: string, cb: (payload: unknown) => void) => void;
        };
    };
    w.__ngxUiPlayFailure = null;
    if (w.__ngxUiPlayHookInstalled) return;

    const channel = w.__STORYBOOK_ADDONS_CHANNEL__;
    if (!channel) return;
    w.__ngxUiPlayHookInstalled = true;

    const describe = (value: unknown): string => {
        if (value === null || value === undefined) return 'unknown error';
        if (typeof value === 'string') return value;
        const err = value as { message?: string; stack?: string };
        return err.stack ?? err.message ?? JSON.stringify(value);
    };

    for (const event of ['playFunctionThrewException', 'storyThrewException']) {
        channel.on(event, (error: unknown) => {
            w.__ngxUiPlayFailure = describe(error);
        });
    }
}

/**
 * Applies the theme-matrix globals ONCE per preview document, before its first
 * story, and never again. Emitting them before every story was the cause of
 * `globalThis.__getContext is not a function` (VRT red on develop, 2026-09-28).
 *
 * The preview answers `updateGlobals` by re-rendering every live story —
 * unconditionally, even when the values are unchanged
 * (`storyRenders.map(r => r.rerender())`). Before every story but a file's
 * first, the live story is the PREVIOUS one, so each visit started a full
 * re-render of it — Angular render plus the addon-a11y axe pass — and did not
 * wait for it. The test-runner's `setCurrentStory` followed at once, and
 * Storybook's `StoryRender.teardown()` gives an outgoing render three
 * `setTimeout(0)` ticks to settle; if it is still pending after that it calls
 * `window.location.reload()`. On a loaded runner (a 2-vCPU GitHub runner, or
 * this container pinned with `taskset -c 0,1`) axe is still running, so the
 * preview reloaded itself between `__test` and `postVisit`. The reload drops
 * the test-runner's injected globals, and nothing re-injects them — so the
 * story and every later one in the same file fail.
 * Captured over CDP: a `reload` navigation initiated from `teardown` in
 * `sb-preview/runtime.js`.
 *
 * The same stray re-render is why a story's a11y report could describe the
 * previous story's DOM: its `storyFinished` can reach `__test`'s listener
 * first.
 *
 * Globals live in the preview's store and survive story switches, so once per
 * document is enough. The first emission lands while no story has rendered
 * (setup loads a bare `iframe.html`), so there is nothing to re-render. The
 * flag lives on `window` rather than in this worker so that a document the
 * runner replaces (its navigation recovery) gets the globals again.
 */
function applyGlobalsOnce([lookValue, modeValue, contrastValue, uiScaleValue]: readonly [
    string,
    string,
    string,
    string,
]): void {
    const w = window as unknown as {
        __ngxUiGlobalsApplied?: boolean;
        __STORYBOOK_ADDONS_CHANNEL__?: {
            emit: (event: string, payload: unknown) => void;
        };
    };
    if (w.__ngxUiGlobalsApplied) return;
    const channel = w.__STORYBOOK_ADDONS_CHANNEL__;
    if (!channel) return;
    w.__ngxUiGlobalsApplied = true;
    channel.emit('updateGlobals', {
        globals: { look: lookValue, mode: modeValue, contrast: contrastValue, uiScale: uiScaleValue },
    });
}

const originalViewports = new WeakMap<Page, { width: number; height: number }>();

const config: TestRunnerConfig = {
    async preVisit(page, context) {
        await page.evaluate(installPlayFailureListener);
        await page.evaluate(applyGlobalsOnce, [look, mode, contrast, uiScale] as const);
        await prepareDisclosureKeyboard(page, context);
        if (context.id === 'instrument-timeline--long-timeline') {
            const installed = await page.evaluate(() => '__ngxUiKeyboardPress' in window);
            if (!installed) {
                await page.exposeBinding('__ngxUiKeyboardPress', async (_source, key: unknown) => {
                    if (key !== 'PageDown' && key !== 'Home' && key !== 'Tab') {
                        throw new Error(`Unsupported timeline keyboard input: ${String(key)}`);
                    }
                    await page.keyboard.press(key);
                });
            }
        }
        // loadStory returns a PreparedStory; story-specific globals are stored
        // in storyGlobals rather than the rendered context's globals field.
        const story = await getStoryContext(page, context) as Awaited<ReturnType<typeof getStoryContext>> & {
            storyGlobals?: Record<string, unknown>;
        };
        // Set or cleared for every story, so one story's setting cannot leak.
        await page.emulateMedia({
            reducedMotion: story.parameters?.['vrt']?.reducedMotion ? 'reduce' : null,
        });
        const viewport = story.storyGlobals?.['viewport'] as { value?: string; isRotated?: boolean } | undefined;
        const options = story.parameters?.['viewport']?.options;
        const styles = viewport?.value ? options?.[viewport.value]?.styles : undefined;
        const current = page.viewportSize();
        if (current && !originalViewports.has(page)) originalViewports.set(page, current);
        const original = originalViewports.get(page);
        if (styles) {
            const pixels = (value: unknown): number => {
                if (typeof value !== 'string' || !/^[1-9]\d*px$/.test(value)) {
                    throw new Error(`Unsupported story viewport dimension: ${String(value)}`);
                }
                return Number.parseInt(value, 10);
            };
            const width = pixels(styles.width);
            const height = pixels(styles.height);
            await page.setViewportSize(viewport?.isRotated ? { width: height, height: width } : { width, height });
        } else if (original) {
            await page.setViewportSize(original);
        }
    },

    async postVisit(page, context) {
        // `__test` already failed (a11y violation, story error, or a missing
        // `__test` in a reloaded document). The runner rethrows that error
        // after this hook returns, so there is nothing to do here — and
        // anything that throws here REPLACES it. Calling `getStoryContext`
        // on a reloaded document is exactly how a stranded page used to be
        // reported as `globalThis.__getContext is not a function`, naming
        // the symptom instead of the failure.
        //
        if (context.hasFailure) return;

        // `getStoryContext` is not a local lookup: it evaluates
        // `globalThis.__getContext` INSIDE the page, and that global arrives
        // via `page.addScriptTag` in the test-runner's `setupPage`, once per
        // test file. A script tag belongs to its document, so a reload takes
        // it away and nothing puts it back. The one thing that reloaded the
        // preview was the per-story `updateGlobals` — see applyGlobalsOnce.
        // Read the context before the page wait below, in the document
        // `__test` just ran in.
        const storyContext = await getStoryContext(page, context);

        // Re-raise a play-function failure before any of the checks below: a
        // story whose interactions did not hold has nothing worth
        // screenshotting, and the error naming the assertion is the useful
        // output. See installPlayFailureListener for why this is needed.
        const playFailure = await page.evaluate(
            () =>
                (window as unknown as { __ngxUiPlayFailure?: string | null })
                    .__ngxUiPlayFailure,
        );
        if (playFailure) {
            throw new Error(`Play/render failed in ${context.id}:\n${playFailure}`);
        }

        // NOW wait, and note what this wait is for: it is for the SCREENSHOT.
        // Fonts still swapping when the shutter opens is drift nobody caused.
        await waitForPageReady(page);
        // Give overlay/panel play functions' final state a settled frame.
        await page.evaluate(() => new Promise(requestAnimationFrame));

        // Screenshot before the hover sweep so baselines capture resting state.
        // Stories can opt out via `parameters: { vrt: { disable: true } }`.
        if (vrt && !storyContext.parameters?.['vrt']?.disable) {
            // Crop to the story root (not the page): a small component's
            // change must stay a meaningful fraction of the pixels, or the
            // diff threshold dilutes real regressions into the blank canvas.
            const root = page.locator('#storybook-root');
            const image = await root.screenshot({ animations: 'disabled' });
            expect.extend({ toMatchImageSnapshot });
            expect(image).toMatchImageSnapshot({
                // cwd is libs/kit/ngx-ui when run via the package scripts.
                customSnapshotsDir: `${process.cwd()}/.storybook/__image_snapshots__/${snapshotSet}`,
                customSnapshotIdentifier: context.id,
                // Absorb sub-pixel antialiasing drift without hiding real changes.
                failureThreshold: 0.005,
                failureThresholdType: 'percent',
            });
        }

        if (!storyContext.parameters?.['hoverContrast']?.disable) {
            await sweepHoverContrast(
                page,
                context.id,
                !!storyContext.parameters?.['hoverContrast']?.requireChange,
                !!storyContext.parameters?.['hoverContrast']?.requireDistinctFromAncestor,
            );
        }

        // Last: it perturbs layout, so nothing may read the DOM after it.
        if (textSpacing && !storyContext.parameters?.['textSpacing']?.disable) {
            await sweepTextSpacing(page, context.id);
        }
    },
};

export default config;
