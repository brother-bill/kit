#!/usr/bin/env node
/**
 * Every VRT-eligible story has a committed baseline, and every committed
 * baseline still belongs to a story.
 *
 * WHY THIS EXISTS. Adding a story is the one change that can look green
 * everywhere a person checks and still break the release. `pnpm run test` does
 * not run VRT; `vrt.yml` fires on PUSH to main/develop, i.e. after the merge.
 * So a pull request that adds a story reports clean, and the first thing to
 * notice is the release pull request going red with jest-image-snapshot's
 * "New snapshot was not written" — the test-runner runs with `--ci`, which
 * refuses to create a baseline rather than quietly blessing whatever rendered.
 * That is what happened to `Base/Expansion Panel > OnElevatedSurface`
 * (PR #351): 174 baselines committed, 175 stories wanting one.
 *
 * WHY NOT JUST "RUN VRT ON THE PULL REQUEST". Rendering needs the canonical
 * container, a Storybook build and Chromium — minutes of a metered runner per
 * pull request (guidelines/workflow/actions-minutes.md). The *missing
 * baseline* half of the problem needs none of it: story ids come from the
 * source, baseline names come from a directory listing. This check is
 * node-builtins-only and sub-second, so it can run in the pre-push hook and on
 * a pull request for the price of a checkout.
 *
 * It deliberately claims nothing about the pixels. A baseline that exists but
 * has gone stale is drift, and drift is `vrt.yml`'s job.
 *
 * DO NOT VALIDATE THIS AGAINST JEST'S `Snapshots:` LINE. It undercounts, badly
 * and silently, and it is not even stable: two full runs over the same 193
 * passing tests and 177 eligible stories reported 169 and 166. lib-timeline
 * alone reports 2 for 5 — and deleting those five baselines writes all five
 * straight back, so the assertions do happen and the summary is simply
 * miscounting. jest-image-snapshot hand-increments `snapshotState`, and doing
 * that from an async `postVisit` under `jest.retryTimes(2)` drops increments.
 * Measured 2026-09-20; it cost half an hour to not be a bug.
 * The two trustworthy oracles are the ones this file was checked against:
 * `storybook-static/index.json` for the story set (193 ids, exact match), and
 * which files reappear after deletion for the screenshot set.
 *
 * THE ID ALGORITHM IS STORYBOOK'S, NOT OURS. A story id is
 * `toId(title, storyNameFromExport(exportName))`. Reimplementing that is how
 * this check would silently start looking for filenames Storybook never
 * writes, so wherever `storybook/internal/csf` resolves (any checkout with
 * node_modules: the pre-push hook, vrt.yml, a dev machine) every derived id is
 * cross-checked against the real implementation and a disagreement is a hard
 * failure. The vendored fallback exists only so the pull-request job can skip
 * `pnpm install`; everywhere else keeps it honest.
 *
 *   node libs/kit/ngx-ui/scripts/check-vrt-baselines.mjs
 *   pnpm --filter @singularity/ngx-ui run vrt:check-baselines
 */
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PACKAGE_ROOT = resolve(fileURLToPath(import.meta.url), '../..');
const STORIES_ROOT = join(PACKAGE_ROOT, 'src');
const SNAPSHOTS_ROOT = join(PACKAGE_ROOT, '.storybook', '__image_snapshots__');

// ---------------------------------------------------------------- story ids

/** Storybook's `sanitize`, vendored. */
export function sanitize(value) {
    return value
        .toLowerCase()
        .replace(/[ ’–—―′¿'`~!@#$%^&*()_|+\-=?;:'",.<>{}[\]\\/]/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-+/, '')
        .replace(/-+$/, '');
}

/**
 * The word split lodash's `startCase` performs, narrowed to what an
 * ECMAScript identifier can hold — which is all an export name ever is.
 * `startCase` then title-cases each word and joins with spaces, and `sanitize`
 * immediately lowercases and re-joins with hyphens, so the casing round-trip
 * is skipped rather than performed and undone.
 */
export function exportNameWords(exportName) {
    return exportName
        .replace(/[_$]+/g, ' ')
        .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
        .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
        .replace(/([a-zA-Z])([0-9])/g, '$1 $2')
        .replace(/([0-9])([a-zA-Z])/g, '$1 $2')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
}

/** `toId(title, storyNameFromExport(exportName))`, without Storybook loaded. */
export function storyIdFrom(title, exportName) {
    return `${sanitize(title)}--${sanitize(exportNameWords(exportName).join(' '))}`;
}

// ------------------------------------------------------------ source parsing

/**
 * A same-length copy of `source` with the *contents* of strings, template
 * literals and comments replaced by spaces. Delimiters stay, newlines stay, so
 * offsets and line numbers still line up with the original.
 *
 * This is what lets the rest of the file read structure with regexes: an
 * Angular template's `{{ … }}`, a comment's apostrophe and a CSS block's braces
 * are text, and none of them should count as an object literal. `${ … }`
 * interpolations are the exception — they are code, so scanning resumes inside
 * them (and template literals nest, hence the stack).
 */
export function blankLiterals(source) {
    const out = source.split('');
    const blank = (index) => {
        if (out[index] !== undefined && out[index] !== '\n') out[index] = ' ';
    };
    /** One entry per open template literal; `braces` > 0 means "inside `${`". */
    const templates = [];
    let i = 0;

    while (i < source.length) {
        const top = templates.length > 0 ? templates[templates.length - 1] : null;

        // Template text: everything is blanked until `${` or the closing tick.
        if (top !== null && top.braces === 0) {
            const c = source[i];
            if (c === '\\') {
                blank(i);
                blank(i + 1);
                i += 2;
            } else if (c === '`') {
                templates.pop();
                i++;
            } else if (c === '$' && source[i + 1] === '{') {
                top.braces = 1; // `${` and its `}` stay: they balance out
                i += 2;
            } else {
                blank(i);
                i++;
            }
            continue;
        }

        // Ordinary code — possibly inside a `${ … }`.
        const c = source[i];
        const next = source[i + 1];
        if (c === '/' && next === '/') {
            const end = source.indexOf('\n', i);
            const stop = end === -1 ? source.length : end;
            for (let j = i; j < stop; j++) blank(j);
            i = stop;
        } else if (c === '/' && next === '*') {
            const end = source.indexOf('*/', i + 2);
            const stop = end === -1 ? source.length : end + 2;
            for (let j = i; j < stop; j++) blank(j);
            i = stop;
        } else if (c === "'" || c === '"') {
            let j = i + 1;
            while (j < source.length && source[j] !== c && source[j] !== '\n') {
                if (source[j] === '\\') j++;
                j++;
            }
            for (let k = i + 1; k < j; k++) blank(k);
            i = j + 1;
        } else if (c === '`') {
            templates.push({ braces: 0 });
            i++;
        } else if (top !== null && c === '{') {
            top.braces++;
            i++;
        } else if (top !== null && c === '}') {
            top.braces--; // back to 0 -> the template-text branch takes over
            i++;
        } else {
            i++;
        }
    }

    return out.join('');
}

/** Brace depth *before* each character of `clean`. */
function braceDepths(clean) {
    const depths = new Int32Array(clean.length);
    let depth = 0;
    for (let i = 0; i < clean.length; i++) {
        depths[i] = depth;
        if (clean[i] === '{') depth++;
        else if (clean[i] === '}') depth--;
    }
    return depths;
}

/** Index of the `}` closing the `{` at `open`, or -1. */
function matchBrace(clean, open) {
    let depth = 0;
    for (let i = open; i < clean.length; i++) {
        if (clean[i] === '{') depth++;
        else if (clean[i] === '}' && --depth === 0) return i;
    }
    return -1;
}

/**
 * `vrt: { disable: <bool> }` within a span, or undefined when the span says
 * nothing about VRT. Read off the blanked text, so a `vrt:` occurring only in
 * a template or a comment correctly is not a parameter.
 */
function vrtDisableIn(clean, from, to) {
    const match = /\bvrt\s*:\s*\{[^{}]*?\bdisable\s*:\s*(true|false)/s.exec(clean.slice(from, to));
    return match ? match[1] === 'true' : undefined;
}

/** The string literal following `colonIndex`, or null if it is not one. */
function stringValueAfter(source, colonIndex) {
    let i = colonIndex + 1;
    while (i < source.length && /\s/.test(source[i])) i++;
    const quote = source[i];
    if (quote !== "'" && quote !== '"') return null;
    let value = '';
    for (let j = i + 1; j < source.length; j++) {
        if (source[j] === '\\') {
            value += source[j + 1];
            j++;
        } else if (source[j] === quote) {
            return value;
        } else {
            value += source[j];
        }
    }
    return null;
}

/**
 * The story ids a CSF file contributes, in Storybook's own terms: the default
 * export supplies `title`, and every top-level `export const` is a story —
 * that is Storybook's rule rather than a local convention, which is why an
 * exported helper would become one too and none exist here. Stories carrying
 * `parameters.vrt.disable` are dropped, inheriting the meta's value when they
 * do not set their own.
 *
 * Throws on anything it cannot read with confidence. A parser that shrugs and
 * reports zero stories reports a clean tree, which is the one outcome worse
 * than failing.
 */
export function parseStoriesFile(source) {
    const clean = blankLiterals(source);
    const depths = braceDepths(clean);

    let metaOpen;
    const namedDefault = /\bexport\s+default\s+([A-Za-z0-9_$]+)\s*;/.exec(clean);
    if (namedDefault) {
        const declaration = new RegExp(`\\bconst\\s+${namedDefault[1]}\\b[^=]*=\\s*\\{`, 's').exec(
            clean,
        );
        if (!declaration) {
            throw new Error(
                `default export \`${namedDefault[1]}\` is not a \`const … = { … }\` in this file`,
            );
        }
        metaOpen = declaration.index + declaration[0].length - 1;
    } else {
        const inlineDefault = /\bexport\s+default\s*\{/.exec(clean);
        if (!inlineDefault) throw new Error('no default export (CSF meta) found');
        metaOpen = inlineDefault.index + inlineDefault[0].length - 1;
    }

    const metaClose = matchBrace(clean, metaOpen);
    if (metaClose === -1) throw new Error('the meta object literal is not closed');
    const metaDepth = depths[metaOpen];

    let title = null;
    for (const match of clean.slice(metaOpen, metaClose).matchAll(/\btitle\s*:/g)) {
        const at = metaOpen + match.index;
        if (depths[at] !== metaDepth + 1) continue; // nested: argTypes, a story's own data
        title = stringValueAfter(source, at + match[0].length - 1);
        break;
    }
    if (title === null) {
        throw new Error(
            "meta has no `title: '…'` string literal — story ids are derived from it",
        );
    }

    const metaDisabled = vrtDisableIn(clean, metaOpen, metaClose);

    const stories = [];
    for (const match of clean.matchAll(/\bexport\s+const\s+([A-Za-z0-9_$]+)/g)) {
        if (depths[match.index] !== 0) continue;
        const exportName = match[1];
        const equals = clean.indexOf('=', match.index + match[0].length);
        if (equals === -1) throw new Error(`\`export const ${exportName}\` has no initializer`);
        let cursor = equals + 1;
        while (cursor < clean.length && /\s/.test(clean[cursor])) cursor++;
        let end;
        if (clean[cursor] === '{') {
            end = matchBrace(clean, cursor);
            if (end === -1) throw new Error(`\`export const ${exportName}\` is not closed`);
        } else {
            end = clean.indexOf(';', cursor);
            if (end === -1) end = clean.length;
        }
        stories.push({
            exportName,
            id: storyIdFrom(title, exportName),
            disabled: vrtDisableIn(clean, cursor, end + 1) ?? metaDisabled ?? false,
        });
    }

    return { title, stories };
}

// ------------------------------------------------------------------- the run

function walk(dir, predicate, found = []) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) walk(path, predicate, found);
        else if (predicate(entry.name)) found.push(path);
    }
    return found;
}

/**
 * Checks the vendored id algorithm against Storybook's own, when it is
 * installed. A mismatch means this check is looking for filenames Storybook
 * will never write, so it fails rather than reporting on the wrong names.
 */
export async function crossCheckAgainstStorybook(stories) {
    let csf;
    try {
        csf = await import('storybook/internal/csf');
    } catch {
        return false; // no node_modules: the pull-request job's path
    }
    const disagreements = stories
        .map((story) => ({
            story,
            real: csf.toId(story.title, csf.storyNameFromExport(story.exportName)),
        }))
        .filter(({ story, real }) => real !== story.id);
    if (disagreements.length > 0) {
        const lines = disagreements
            .slice(0, 5)
            .map(
                ({ story, real }) =>
                    `    ${story.exportName}: derived ${story.id}, storybook says ${real}`,
            );
        throw new Error(
            `the vendored story-id algorithm disagrees with storybook/internal/csf:\n${lines.join('\n')}\n` +
                '  Bring sanitize()/exportNameWords() back in line with Storybook.',
        );
    }
    return true;
}

/**
 * The roots are parameters so the test can point the check at a scratch tree;
 * the script itself always reads the package's own.
 */
export async function checkBaselines({
    storiesRoot = STORIES_ROOT,
    snapshotsRoot = SNAPSHOTS_ROOT,
} = {}) {
    const storyFiles = walk(storiesRoot, (name) => name.endsWith('.stories.ts')).sort();
    const stories = [];
    for (const file of storyFiles) {
        const relativePath = relative(PACKAGE_ROOT, file);
        let parsed;
        try {
            parsed = parseStoriesFile(readFileSync(file, 'utf8'));
        } catch (error) {
            throw new Error(`${relativePath}: ${error.message}`);
        }
        for (const story of parsed.stories) {
            stories.push({ ...story, title: parsed.title, file: relativePath });
        }
    }
    if (stories.length === 0) throw new Error(`no stories found under ${storiesRoot}`);

    const crossChecked = await crossCheckAgainstStorybook(stories);

    // One baseline set per look/mode/UI scale (`<look>-<mode>` at scale 1,
    // `<look>-<mode>-ui-<scale>` otherwise; .storybook/test-runner.ts names
    // them); whichever are committed are the ones that have to stay complete,
    // each on its own. Today that is `material-light` and
    // `material-light-ui-1.25`: every story is snapshotted at both scales.
    let suites;
    try {
        suites = readdirSync(snapshotsRoot, { withFileTypes: true })
            .filter((entry) => entry.isDirectory() && entry.name !== '__diff_output__')
            .map((entry) => entry.name)
            .sort();
    } catch {
        throw new Error(`no baseline directory at ${relative(PACKAGE_ROOT, snapshotsRoot)}`);
    }
    if (suites.length === 0) throw new Error('no baseline sets are committed');

    const expected = stories.filter((story) => !story.disabled);
    const wanted = new Set(expected.map((story) => story.id));
    const missing = [];
    const orphaned = [];
    for (const suite of suites) {
        const present = new Set(
            walk(join(snapshotsRoot, suite), (name) => name.endsWith('.png'))
                .filter((path) => !path.includes('__diff_output__'))
                .map((path) => basename(path, '.png')),
        );
        for (const story of expected) {
            if (!present.has(story.id)) missing.push({ suite, ...story });
        }
        for (const id of present) {
            if (!wanted.has(id)) orphaned.push({ suite, id });
        }
    }

    return { suites, stories, expected, missing, orphaned, crossChecked };
}

async function main() {
    const { suites, expected, missing, orphaned, crossChecked } = await checkBaselines();

    if (missing.length === 0 && orphaned.length === 0) {
        console.log(
            `check-vrt-baselines: ${expected.length} VRT stories, all baselined in ${suites.join(', ')}` +
                (crossChecked ? '' : ' (story ids derived without storybook installed)'),
        );
        return 0;
    }

    if (missing.length > 0) {
        console.error(`check-vrt-baselines: ${missing.length} story(s) have no committed baseline:`);
        for (const story of missing) {
            console.error(`\n  ${story.suite}/${story.id}.png`);
            console.error(`      ${story.title} › ${story.exportName}`);
            console.error(`      ${story.file}`);
        }
        console.error(
            '\n  VRT runs with --ci, which refuses to write a new snapshot — so this fails the' +
                '\n  release rather than blessing a render nobody looked at. Capture it in the' +
                '\n  canonical container, LOOK AT THE IMAGE, then commit only the new file:' +
                '\n      libs/kit/ngx-ui/scripts/vrt-in-container.sh update' +
                '\n  No docker? Dispatch .github/workflows/vrt.yml with update_baselines=true and' +
                '\n  take the new PNG out of the `vrt-baselines` artifact.' +
                '\n  A story that should never be screenshotted (an animation, a live clock) opts' +
                "\n  out instead: parameters: { vrt: { disable: true } }.",
        );
    }

    if (orphaned.length > 0) {
        console.error(
            `\ncheck-vrt-baselines: ${orphaned.length} baseline(s) belong to no VRT story:`,
        );
        for (const orphan of orphaned) console.error(`  ${orphan.suite}/${orphan.id}.png`);
        console.error(
            '\n  The story was renamed, deleted, or opted out of VRT. Delete the file — a' +
                '\n  baseline nothing compares against is never wrong and never right, and it' +
                '\n  hides the rename that produced it.',
        );
    }

    return 1;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
    main().then(
        (code) => process.exit(code),
        (error) => {
            console.error(`check-vrt-baselines: ${error.message}`);
            process.exit(1);
        },
    );
}
