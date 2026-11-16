import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The game interaction-state primitives (owner, 2026-11-03: hover is a fill,
 * selected + hover is that fill plus a stripe, disabled is grayed with no
 * hover, one system for buttons, tabs, rows and cells). These are SCSS
 * mixins, so the spec pins their sources: the browser behavior behind each
 * selector is the platform's, the selector list is ours.
 */
const read = (file: string) => readFileSync(join(__dirname, file), 'utf8');
const STATES = read('_game-states.scss');
const BUTTON = read('_game-button.scss');
const SCROLLBAR = read('_game-scrollbar.scss');
const CHECK = read('_game-check.scss');
const CHOICE = read('_game-choice.scss');
const FOCUS = read('_game-focus.scss');
const THEMES = ['../themes/_retro.scss', '../themes/_material.scss'].map(read);

describe('game interaction states', () => {
    it('draws the whole ladder, every state gated off disabled controls', () => {
        expect(STATES).toMatch(/&:hover:not\(#\{\$off\}\)/);
        expect(STATES).toMatch(/&:active:not\(#\{\$off\}\)/);
        expect(STATES).toMatch(/&:is\(#\{\$picked\}\):hover:not\(#\{\$off\}\)[^}]*inset var\(--lib-game-selected-hover-stripe/s);
        expect(STATES).toContain(`$off: ":disabled, [aria-disabled='true']"`);
        expect(STATES).toMatch(/&:is\(#\{\$off\}\)\s*\{[^}]*cursor: not-allowed;[^}]*opacity:/s);
    });

    it('marks "picked" from the ARIA state, so the look cannot drift from what AT hears', () => {
        for (const attr of ["[aria-pressed='true']", "[aria-selected='true']", "[aria-checked='true']"]) {
            expect(STATES).toContain(`"${attr}"`);
        }
    });

    it('reads the button tokens as fallbacks, so one theme restyles rows and buttons alike', () => {
        for (const token of ['--lib-game-btn-bg-hover', '--lib-game-btn-bg-active', '--lib-game-btn-bg-selected']) {
            expect(STATES).toContain(token);
        }
    });

    it('ships the template hook in both looks, at a weight that beats an encapsulated resting class', () => {
        expect(STATES).toContain('[data-lib-state][data-lib-state]');
        for (const theme of THEMES) {
            expect(theme).toContain('@include game-states.game-states-component();');
            expect(theme).toMatch(/@forward[^;]*game-states[^;]*game-interactive-states/s);
        }
    });

    it('gives the button the same ladder: a hover edge, a pressed fill, aria-selected as picked', () => {
        expect(BUTTON).toContain('--lib-game-btn-border-color-hover');
        expect(BUTTON).toContain('--lib-game-btn-bg-active');
        expect(BUTTON).toContain("[aria-selected='true']");
        expect(BUTTON).toContain('--lib-game-selected-hover-stripe');
    });

    it('floors every game button at the touch target on a coarse pointer, and only there', () => {
        const coarse = /@media \(pointer: coarse\) \{([^}]*)\}/.exec(BUTTON)?.[1] ?? '';
        expect(coarse).toContain(
            'min-height: max(var(--lib-game-btn-min-height, 44px), var(--lib-game-btn-touch-target, 44px));',
        );
        expect(coarse).toContain('min-width: var(--lib-game-btn-touch-target, 44px);');
        // The label sits in the middle of the added height, inline-block or not.
        expect(coarse).toContain('align-content: center;');
        // Outside the query the min-height token alone decides, so a mouse
        // keeps whatever dense layout the app chose.
        expect(BUTTON.replace(/@media \(pointer: coarse\) \{[^}]*\}/, '')).not.toContain('--lib-game-btn-touch-target,');
    });
});

describe('game scrollbar and checkbox', () => {
    it('drives native and custom scrollbars from one token set, with a thin variant', () => {
        expect(SCROLLBAR).toContain('--lib-game-scrollbar-size-thin');
        expect(SCROLLBAR).toMatch(/@if \$thin \{\s*scrollbar-width: thin;/);
        expect(SCROLLBAR).toContain('scrollbar-color: var(--lib-game-scrollbar-thumb');
    });

    it('keeps the native checkbox, opt-out per input, and hands forced colors back to the system', () => {
        // A libGameCheckbox is the choice component's to draw, at its own size.
        expect(CHECK).toContain("input[type='checkbox']:not([data-lib-native], .lib-game-checkbox)");
        expect(CHECK).toMatch(/@media \(forced-colors: active\)\s*\{\s*appearance: auto;/);
        // Checked is a fill AND a tick, never color alone (1.4.1).
        expect(CHECK).toMatch(/&:checked\s*\{[^}]*background:[\s\S]*?&::before\s*\{\s*transform: scale\(1\)/);
        // The tick is sized off the box: a percentage resolved to 0 in its grid track.
        expect(CHECK).toContain('width: calc(#{$size} * 0.7);');
        // Hover only where a pointer hovers: a tap left it stuck on touch.
        expect(CHECK).toMatch(/@media \(hover: hover\)\s*\{\s*&:hover:not\(:disabled\)/);
    });

    it('draws a choice row: a 44px target whose ROW is the cursor, the box inside it ringless', () => {
        expect(CHOICE).toContain('min-height: var(--lib-game-choice-min-height, 44px);');
        expect(CHOICE).toMatch(/&:focus-within\s*\{\s*outline: var\(--lib-game-ring-width, 2px\) solid/);
        expect(CHOICE).toMatch(/\.lib-game-choice__input:focus\s*\{\s*outline: none !important;/);
        // A bare input keeps its own ring.
        expect(CHOICE).toMatch(/\.lib-game-checkbox:not\(\.lib-game-choice__input\):focus,[\s\S]*?outline:/);
        // The app-wide ring leaves an in-row input to its row.
        expect(FOCUS).toMatch(/\$skip: \([^)]*'\.lib-game-choice__input'/);
        // The radio's checked state is a dot (shape), and forced colors go to the system.
        expect(CHOICE).toMatch(/\.lib-game-radio\s*\{[\s\S]*?&:checked\s*\{[\s\S]*?&::before\s*\{\s*transform: scale\(1\)/);
        expect(CHOICE).toMatch(/\.lib-game-radio\s*\{[\s\S]*?@media \(forced-colors: active\)\s*\{\s*appearance: auto;/);
        for (const theme of THEMES) expect(theme).toContain('@include game-choice.game-choice-component();');
    });
});
