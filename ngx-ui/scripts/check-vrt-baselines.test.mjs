/**
 * Tests for check-vrt-baselines.mjs. Node builtins only, like the script.
 *
 * The check reads CSF files with regexes over blanked-out literals rather than
 * a TypeScript AST, which is what keeps it dependency-free and sub-second — and
 * also what makes it worth testing. The failure that matters is not a crash: it
 * is a parser that quietly reports fewer stories than exist, because then the
 * gate says "all baselined" about a tree it never looked at. Every case below
 * is a shape that would produce exactly that.
 *
 *   node --test libs/kit/ngx-ui/scripts/check-vrt-baselines.test.mjs
 */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import {
    blankLiterals,
    checkBaselines,
    crossCheckAgainstStorybook,
    exportNameWords,
    parseStoriesFile,
    sanitize,
    storyIdFrom,
} from './check-vrt-baselines.mjs';

test('sanitize matches Storybook on the punctuation real titles carry', () => {
    assert.equal(sanitize('Base/Expansion Panel'), 'base-expansion-panel');
    assert.equal(
        sanitize('Base/Editable Cell/Object Cell (tree editor)'),
        'base-editable-cell-object-cell-tree-editor',
    );
    assert.equal(sanitize('A11y/Toolbar Sectioned Navigation'), 'a11y-toolbar-sectioned-navigation');
});

test('export names split the way lodash startCase does', () => {
    assert.deepEqual(exportNameWords('OnElevatedSurface'), ['On', 'Elevated', 'Surface']);
    assert.deepEqual(exportNameWords('FitMonthAt1440p'), ['Fit', 'Month', 'At', '1440', 'p']);
    assert.deepEqual(exportNameWords('LabelForScreenReadersOnly'), [
        'Label',
        'For',
        'Screen',
        'Readers',
        'Only',
    ]);
});

test('storyIdFrom produces the filename VRT writes', () => {
    assert.equal(
        storyIdFrom('Base/Expansion Panel', 'OnElevatedSurface'),
        'base-expansion-panel--on-elevated-surface',
    );
    assert.equal(
        storyIdFrom('Base/Grid Calendar', 'FitMonthAt1440p'),
        'base-grid-calendar--fit-month-at-1440-p',
    );
});

test('blankLiterals keeps offsets and hides literal braces from the structure scan', () => {
    const source = "const a = { t: `<p>{{ '{ \"id\": 1 }' }}</p>`, b: 2 };";
    const clean = blankLiterals(source);
    assert.equal(clean.length, source.length, 'offsets must stay aligned with the original');
    // The two braces left are the object literal's own; the template's are gone.
    assert.equal((clean.match(/[{}]/g) ?? []).join(''), '{}');
    assert.match(clean, /b: 2/, 'code outside the literal is untouched');
});

test('blankLiterals resumes scanning inside ${ } and survives nesting', () => {
    const source = 'const a = `x${ `y${ 1 }z` }w`; const b = { c: 1 };';
    const clean = blankLiterals(source);
    assert.equal(clean.length, source.length);
    assert.match(clean, /c: 1/, 'the object after a nested template is still visible');
    // Template *text* (x, y, z, w) is blanked; the interpolated `1` is code.
    assert.doesNotMatch(clean, /[xyzw]/);
    assert.equal(clean, 'const a = ` ${ ` ${ 1 } ` } `; const b = { c: 1 };');
});

test('blankLiterals removes comments, including ones holding quotes and braces', () => {
    const source = "// don't { count } this\nconst a = { b: 1 };\n/* nor { this } */";
    const clean = blankLiterals(source);
    assert.equal(clean.length, source.length);
    assert.equal((clean.match(/[{}]/g) ?? []).join(''), '{}');
});

const META = `
import type { Meta, StoryObj } from '@storybook/angular';

/** A doc comment mentioning title: 'Not This'. */
const meta: Meta<Thing> = {
    title: 'Base/Thing',
    component: ThingComponent,
    argTypes: { header: { title: 'Nested, not the meta title' } },
    render: (args) => ({
        props: args,
        template: \`<div title="also not it">{{ x }}</div>\`,
    }),
};

export default meta;
type Story = StoryObj<Thing>;

export const Collapsed: Story = {};
export const OnElevatedSurface: Story = { parameters: { hoverContrast: { requireChange: true } } };
`;

test('parseStoriesFile reads the meta title, not a nested or templated one', () => {
    const { title, stories } = parseStoriesFile(META);
    assert.equal(title, 'Base/Thing');
    assert.deepEqual(
        stories.map((story) => story.id),
        ['base-thing--collapsed', 'base-thing--on-elevated-surface'],
    );
    assert.deepEqual(
        stories.map((story) => story.disabled),
        [false, false],
    );
});

test('parseStoriesFile honors per-story vrt opt-out', () => {
    const { stories } = parseStoriesFile(`
        const meta = { title: 'Instrument/Live dot' };
        export default meta;
        export const Nominal = {
            args: { state: 'nominal' },
            parameters: {
                // The lamp breathes; a mid-animation frame is noise.
                vrt: { disable: true },
            },
        };
        export const Still = { args: { state: 'idle' } };
    `);
    assert.deepEqual(
        stories.map((story) => [story.exportName, story.disabled]),
        [
            ['Nominal', true],
            ['Still', false],
        ],
    );
});

test('a meta-level opt-out applies to every story, and a story can opt back in', () => {
    const { stories } = parseStoriesFile(`
        const meta = { title: 'Foundations/Motion', parameters: { vrt: { disable: true } } };
        export default meta;
        export const Durations = {};
        export const StillFrame = { parameters: { vrt: { disable: false } } };
    `);
    assert.deepEqual(
        stories.map((story) => [story.exportName, story.disabled]),
        [
            ['Durations', true],
            ['StillFrame', false],
        ],
    );
});

test('a `vrt:` that only appears in a template is not a parameter', () => {
    const { stories } = parseStoriesFile(`
        const meta = { title: 'Base/Thing' };
        export default meta;
        export const Default = {
            render: () => ({ template: \`<code>vrt: { disable: true }</code>\` }),
        };
    `);
    assert.deepEqual(stories.map((story) => story.disabled), [false]);
});

test('an inline default export works, and non-top-level consts are not stories', () => {
    const { title, stories } = parseStoriesFile(`
        export default { title: 'Base/Thing' };
        export const Default = {};
        function helper() {
            const Inner = {};
            return Inner;
        }
    `);
    assert.equal(title, 'Base/Thing');
    assert.deepEqual(stories.map((story) => story.exportName), ['Default']);
});

test('an unreadable file throws rather than reporting zero stories', () => {
    assert.throws(() => parseStoriesFile('export const Default = {};'), /no default export/);
    assert.throws(
        () => parseStoriesFile("const meta = { component: X };\nexport default meta;"),
        /no `title/,
    );
});

test('the vendored id algorithm agrees with storybook/internal/csf on every real story', async (t) => {
    const { stories, crossChecked } = await checkBaselines();
    assert.ok(stories.length > 100, 'the real tree should parse into the full story set');
    // crossCheckAgainstStorybook throws on disagreement and returns false when
    // storybook is not installed — which is the pull-request job's situation,
    // not a failure. Say so rather than passing silently: a green line here
    // would otherwise read as "the ids were verified" when nothing was.
    if (!crossChecked) {
        t.skip('storybook/internal/csf not resolvable — run after `pnpm install` to verify ids');
        return;
    }
    assert.equal(await crossCheckAgainstStorybook(stories), true);
});

test('every committed folder is a set of its own, so a story needs a baseline in each', async (t) => {
    const root = mkdtempSync(join(tmpdir(), 'check-vrt-baselines-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const storiesRoot = join(root, 'src');
    const snapshotsRoot = join(root, '__image_snapshots__');
    mkdirSync(storiesRoot, { recursive: true });
    writeFileSync(
        join(storiesRoot, 'thing.stories.ts'),
        "export default { title: 'Base/Thing' };\nexport const One = {};\nexport const Two = {};\n",
    );
    const baseline = (suite, id) => {
        mkdirSync(join(snapshotsRoot, suite), { recursive: true });
        writeFileSync(join(snapshotsRoot, suite, `${id}.png`), '');
    };
    // Scale 1 is complete; the 1.25 set lacks Two and keeps a renamed story.
    baseline('material-light', 'base-thing--one');
    baseline('material-light', 'base-thing--two');
    baseline('material-light-ui-1.25', 'base-thing--one');
    baseline('material-light-ui-1.25', 'base-thing--old-name');
    mkdirSync(join(snapshotsRoot, 'material-light-ui-1.25', '__diff_output__'));

    const { suites, missing, orphaned } = await checkBaselines({ storiesRoot, snapshotsRoot });
    assert.deepEqual(suites, ['material-light', 'material-light-ui-1.25']);
    assert.deepEqual(
        missing.map((story) => `${story.suite}/${story.id}`),
        ['material-light-ui-1.25/base-thing--two'],
    );
    assert.deepEqual(orphaned, [{ suite: 'material-light-ui-1.25', id: 'base-thing--old-name' }]);
});
