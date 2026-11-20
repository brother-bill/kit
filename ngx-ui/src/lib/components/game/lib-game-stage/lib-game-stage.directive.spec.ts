import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LibGameStageDirective } from './lib-game-stage.directive';

@Component({
    standalone: true,
    imports: [LibGameStageDirective],
    template: `
        <div class="lib-game-stage-frame">
            <canvas libGameStage [focusable]="editing()" role="img" aria-label="The camp yard"></canvas>
        </div>
    `,
})
class FramedHost {
    readonly editing = signal(true);
}

@Component({
    standalone: true,
    imports: [LibGameStageDirective],
    template: `<canvas libGameStage role="img" aria-label="The camp yard"></canvas>`,
})
class UnframedHost {}

const canvasOf = (root: HTMLElement) => root.querySelector('canvas')!;

describe('LibGameStageDirective', () => {
    afterEach(() => vi.restoreAllMocks());

    it('makes the canvas a tab stop by default, with the stage class the ring keys off', () => {
        const fixture = TestBed.createComponent(FramedHost);
        fixture.detectChanges();
        const canvas = canvasOf(fixture.nativeElement);
        expect(canvas.getAttribute('tabindex')).toBe('0');
        expect(canvas.classList).toContain('lib-game-stage');
    });

    it('takes it out of the tab order (-1, still focusable from script) when not focusable', () => {
        const fixture = TestBed.createComponent(FramedHost);
        fixture.detectChanges();
        fixture.componentInstance.editing.set(false);
        fixture.detectChanges();
        const canvas = canvasOf(fixture.nativeElement);
        expect(canvas.getAttribute('tabindex')).toBe('-1');
        canvas.focus();
        expect(document.activeElement).toBe(canvas);
        fixture.componentInstance.editing.set(true);
        fixture.detectChanges();
        expect(canvas.getAttribute('tabindex')).toBe('0');
    });

    it('accepts the attribute form, focusable="false"', () => {
        @Component({
            standalone: true,
            imports: [LibGameStageDirective],
            template: `<div class="lib-game-stage-frame"><canvas libGameStage focusable="false"></canvas></div>`,
        })
        class AttributeHost {}
        const fixture = TestBed.createComponent(AttributeHost);
        fixture.detectChanges();
        expect(canvasOf(fixture.nativeElement).getAttribute('tabindex')).toBe('-1');
    });

    it('warns in dev mode when the canvas has no frame to draw the dark half', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const fixture = TestBed.createComponent(UnframedHost);
        await fixture.whenStable();
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('lib-game-stage-frame'), canvasOf(fixture.nativeElement));
    });

    it('does not warn when the frame is there', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const fixture = TestBed.createComponent(FramedHost);
        await fixture.whenStable();
        expect(warn).not.toHaveBeenCalled();
    });
});

/**
 * The ring is SCSS, so (as game-states.spec does) the spec pins its source:
 * the browser's behavior behind each selector is the platform's, the
 * selectors and the geometry are ours.
 */
describe('the game stage ring', () => {
    const styles = join(__dirname, '../../../styles');
    const read = (file: string) => readFileSync(join(styles, file), 'utf8');
    const STAGE = read('components/_game-stage.scss');
    const FOCUS = read('components/_game-focus.scss');
    const LOOKS = ['themes/_material.scss', 'themes/_retro.scss'].map(read);
    const WIDTH = '$-width: var(--lib-game-ring-stage-width, var(--lib-game-ring-strong-width, 3px));';

    it('draws on :focus, never :focus-visible, so a pad focus paints it', () => {
        expect(STAGE).toContain('.lib-game-stage:focus {');
        expect(STAGE).toContain('.lib-game-stage-frame:has(> .lib-game-stage:focus)::after {');
        expect(STAGE.replace(/\/\*[\s\S]*?\*\//g, '')).not.toContain(':focus-visible');
    });

    it('is two-tone and inset: a light outline at the edge, a dark band just inside it', () => {
        expect(STAGE).toContain(WIDTH);
        expect(STAGE).toContain('outline: $-width solid var(--lib-game-ring-stage-light, #ffffff) !important;');
        expect(STAGE).toContain('outline-offset: calc(-1 * #{$-width}) !important;');
        expect(STAGE).toMatch(/::after \{[^}]*content: '';[^}]*position: absolute;[^}]*inset: \$-width;/s);
        expect(STAGE).toMatch(/::after \{[^}]*border: \$-width solid var\(--lib-game-ring-stage-dark, #000000\);/s);
        expect(STAGE).toMatch(/::after \{[^}]*pointer-events: none;/s);
        // Never an inset box shadow: the canvas paints over it.
        expect(STAGE).not.toMatch(/box-shadow:/);
    });

    it('stays two-tone in the system palette under forced colors', () => {
        expect(STAGE).toMatch(/\.lib-game-stage:focus \{[^@]*@media \(forced-colors: active\) \{\s*outline-color: Highlight !important;/s);
        expect(STAGE).toMatch(/::after \{[^}]*@media \(forced-colors: active\) \{\s*border-color: Canvas;/s);
    });

    it('gives the frame a containing block and the canvas a block box, at zero specificity', () => {
        expect(STAGE).toMatch(/:where\(\.lib-game-stage-frame\) \{\s*position: relative;/);
        expect(STAGE).toMatch(/:where\(\.lib-game-stage\) \{\s*display: block;/);
    });

    it('ships in both looks', () => {
        for (const look of LOOKS) {
            expect(look).toContain("@use '../components/game-stage' as game-stage;");
            expect(look).toContain('@include game-stage.game-stage-component();');
        }
    });

    it('leaves the app-wide ring skipping every canvas', () => {
        expect(FOCUS).toMatch(/\$skip: \(\s*'canvas',/);
    });
});
