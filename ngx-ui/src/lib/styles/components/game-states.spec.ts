import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The game interaction-state primitives (owner, 2026-11-03: hover is a fill,
 * selected + hover is that fill plus a stripe, disabled is greyed with no
 * hover, one system for buttons, tabs, rows and cells). These are SCSS
 * mixins, so the spec pins their sources: the browser behaviour behind each
 * selector is the platform's, the selector list is ours.
 */
const read = (file: string) => readFileSync(join(__dirname, file), 'utf8');
const STATES = read('_game-states.scss');
const BUTTON = read('_game-button.scss');
const SCROLLBAR = read('_game-scrollbar.scss');
const CHECK = read('_game-check.scss');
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
});

describe('game scrollbar and checkbox', () => {
    it('drives native and custom scrollbars from one token set, with a thin variant', () => {
        expect(SCROLLBAR).toContain('--lib-game-scrollbar-size-thin');
        expect(SCROLLBAR).toMatch(/@if \$thin \{\s*scrollbar-width: thin;/);
        expect(SCROLLBAR).toContain('scrollbar-color: var(--lib-game-scrollbar-thumb');
    });

    it('keeps the native checkbox, opt-out per input, and hands forced colours back to the system', () => {
        expect(CHECK).toContain("input[type='checkbox']:not([data-lib-native])");
        expect(CHECK).toMatch(/@media \(forced-colors: active\)\s*\{\s*appearance: auto;/);
        // Checked is a fill AND a tick, never colour alone (1.4.1).
        expect(CHECK).toMatch(/&:checked\s*\{[^}]*background:[\s\S]*?&::before\s*\{\s*transform: scale\(1\)/);
    });
});
