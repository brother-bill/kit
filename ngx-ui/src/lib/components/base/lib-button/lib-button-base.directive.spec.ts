import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { describe, expect, it } from 'vitest';
import { LibGameButtonDirective } from '../../game/lib-game-button/lib-game-button.directive';
import type { LibButtonType } from './lib-button-base.directive';
import { LibButtonBaseDirective } from './lib-button-base.directive';
import { LibBtnDirective } from './lib-btn.directive';

@Component({
    standalone: true,
    imports: [LibBtnDirective, LibGameButtonDirective],
    template: `
        <form>
            <button libBtn appearance="filled" class="app">Save</button>
            <button libGameBtn class="game">Confirm</button>
            <button libBtn type="button" class="app-static">Cancel</button>
            <button libBtn [type]="bound()" class="app-bound">Send</button>
            <a libBtn href="/" class="app-link">Home</a>
        </form>
    `,
})
class SideBySideHost {
    readonly bound = signal<LibButtonType>('submit');
}

describe('LibButtonBaseDirective', () => {
    const setup = () => {
        const fixture = TestBed.createComponent(SideBySideHost);
        fixture.detectChanges();
        const el = (cls: string) =>
            (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`.${cls}`)!;
        return { fixture, el };
    };

    it('is the one base of libBtn and libGameBtn, which coexist side by side', () => {
        const { fixture, el } = setup();
        expect(fixture.debugElement.query(By.css('.app')).injector.get(LibBtnDirective)).toBeInstanceOf(
            LibButtonBaseDirective,
        );
        expect(
            fixture.debugElement.query(By.css('.game')).injector.get(LibGameButtonDirective),
        ).toBeInstanceOf(LibButtonBaseDirective);

        // Each keeps its own look: neither class leaks onto the other.
        expect(el('app').classList).toContain('lib-btn');
        expect(el('app').classList).not.toContain('lib-game-btn');
        expect(el('game').classList).toContain('lib-game-btn');
        expect(el('game').classList).not.toContain('lib-btn');
    });

    it("resolves type per directive: libBtn keeps the native default, libGameBtn defaults to 'button'", () => {
        const { el } = setup();
        // A libBtn in a form still submits it, as a plain <button> does.
        expect(el('app').hasAttribute('type')).toBe(false);
        expect(el('game').getAttribute('type')).toBe('button');
        expect(el('app-static').getAttribute('type')).toBe('button');
        expect(el('app-link').hasAttribute('type')).toBe(false);
    });

    it('follows a bound type', () => {
        const { fixture, el } = setup();
        expect(el('app-bound').getAttribute('type')).toBe('submit');
        fixture.componentInstance.bound.set('button');
        fixture.detectChanges();
        expect(el('app-bound').getAttribute('type')).toBe('button');
    });
});

describe('the focus-ring token set', () => {
    const read = (path: string) =>
        readFileSync(join(__dirname, path), 'utf8')
            .replace(/\/\*[\s\S]*?\*\//g, '')
            .replace(/(^|[^:])\/\/[^\n]*/g, '$1')
            .replace(/\s+/g, ' ');
    const libBtn = read('lib-btn.directive.scss');
    const gameBtn = read('../../../styles/components/_game-button.scss');

    it("libBtn's ring reads the shared tokens, falling back to today's 2px primary ring", () => {
        expect(libBtn).toContain(
            '&:focus-visible { outline: var(--lib-focus-ring-width, 2px) solid var(--lib-focus-ring-color, var(--ui-primary)); outline-offset: var(--lib-focus-ring-offset, 2px); }',
        );
    });

    it("libGameBtn's ring takes its colour and width from the same tokens in every look", () => {
        for (const look of ['.look-retro', '.look-material']) {
            const block = new RegExp(`\\${look} \\{([^}]*)\\}`).exec(gameBtn)?.[1] ?? '';
            expect(block).toMatch(/--lib-game-btn-focus-ring: var\(--lib-focus-ring-color, /);
            expect(block).toContain('--lib-game-ring-width: var(--lib-focus-ring-width, 2px);');
        }
        // The game ring's own geometry is unchanged: on :focus, inset.
        expect(gameBtn).toMatch(
            /&:focus \{ outline: var\(--lib-game-ring-width, 2px\) solid var\(--lib-game-btn-focus-ring/,
        );
        expect(gameBtn).toContain('outline-offset: var(--lib-game-ring-offset, -3px) !important');
    });
});
