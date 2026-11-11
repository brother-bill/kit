import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { LibInteractiveDirective } from './lib-interactive.directive';

@Component({
    standalone: true,
    imports: [LibInteractiveDirective],
    template: `<div libInteractive [disabled]="off()" (click)="clicks = clicks + 1">Open</div>`,
})
class HostComponent {
    readonly off = signal(false);
    clicks = 0;
}

function setup() {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const el = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[libInteractive]')!;
    const fire = (type: 'keydown' | 'keyup', key: string, init: KeyboardEventInit = {}) => {
        const event = new KeyboardEvent(type, { key, bubbles: true, cancelable: true, ...init });
        el.dispatchEvent(event);
        return event;
    };
    return { fixture, host: fixture.componentInstance, el, fire };
}

describe('LibInteractiveDirective — the button pattern rule', () => {
    it('clicks on Enter at keydown', () => {
        const { host, fire } = setup();
        expect(fire('keydown', 'Enter').defaultPrevented).toBe(true);
        expect(host.clicks).toBe(1);
    });

    it('clicks on Space at keyup, not keydown, and cancels the page scroll', () => {
        const { host, fire } = setup();
        expect(fire('keydown', ' ').defaultPrevented).toBe(true);
        expect(host.clicks).toBe(0);
        fire('keyup', ' ');
        expect(host.clicks).toBe(1);
    });

    it('never clicks on auto-repeat', () => {
        const { host, fire } = setup();
        fire('keydown', 'Enter');
        fire('keydown', 'Enter', { repeat: true });
        fire('keydown', ' ');
        fire('keydown', ' ', { repeat: true });
        fire('keyup', ' ');
        expect(host.clicks).toBe(2);
    });

    it('drops a Space that focus left before its keyup', () => {
        const { host, el, fire } = setup();
        fire('keydown', ' ');
        el.dispatchEvent(new FocusEvent('blur'));
        fire('keyup', ' ');
        expect(host.clicks).toBe(0);
    });

    it('does nothing while disabled', () => {
        const { fixture, host, fire } = setup();
        host.off.set(true);
        fixture.detectChanges();
        fire('keydown', 'Enter');
        fire('keydown', ' ');
        fire('keyup', ' ');
        expect(host.clicks).toBe(0);
    });
});

describe('LibInteractiveDirective — styles (audit LIB-29)', () => {
    it('injects no <style> at run time (SSR- and strict-CSP-safe)', () => {
        const before = document.head.querySelectorAll('style').length;
        const { el } = setup();
        expect(el.classList).toContain('lib-interactive');
        expect(document.getElementById('lib-interactive-styles')).toBeNull();
        expect(document.head.querySelectorAll('style').length).toBe(before);
    });

    it('ships its rules in the theme: interactive-theme(), emitted by components()', () => {
        const scss = readFileSync(join(__dirname, '../styles/_components.scss'), 'utf8');
        const start = scss.indexOf('@mixin interactive-theme()');
        expect(start).toBeGreaterThanOrEqual(0);
        const mixin = scss.slice(start, scss.indexOf('\n}\n', start));
        expect(mixin).toMatch(/\.lib-interactive:focus-visible\s*{[^}]*outline: 2px solid var\(--ui-primary\)/);
        expect(mixin).toMatch(/\.lib-interactive--disabled\s*{/);
        const components = scss.slice(scss.indexOf('@mixin components()'));
        expect(components).toContain('@include interactive-theme();');
    });
});
