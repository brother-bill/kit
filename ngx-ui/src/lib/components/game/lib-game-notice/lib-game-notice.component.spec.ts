import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { LibGameNoticeComponent, type LibGameNoticeTone } from './lib-game-notice.component';

@Component({
    standalone: true,
    imports: [LibGameNoticeComponent],
    template: `
        <lib-game-notice [tone]="tone()" [dismissible]="dismissible()" [dismissLabel]="label()" (dismissed)="dismissals = dismissals + 1">
            <strong libGameNoticeTitle>The servers are slow</strong>
            <span libGameNoticeDescription>Your adventure keeps going.</span>
            <a libGameNoticeAction href="/status.html">What's going on?</a>
            <em>Loose content</em>
        </lib-game-notice>
    `,
})
class HostComponent {
    readonly tone = signal<LibGameNoticeTone>('warn');
    readonly dismissible = signal(false);
    readonly label = signal('');
    dismissals = 0;
}

function render() {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const notice = el.querySelector<HTMLElement>('lib-game-notice')!;
    const update = (fn: (host: HostComponent) => void) => {
        fn(fixture.componentInstance);
        fixture.detectChanges();
    };
    return { fixture, el, notice, update };
}

/** The component's compiled CSS, one rule per selector. */
function rules(): Map<string, string> {
    const css = ((LibGameNoticeComponent as unknown as { ɵcmp: { styles: string[] } }).ɵcmp.styles)
        .join('\n')
        .replace(/\/\*[\s\S]*?\*\//g, '');
    return new Map([...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map(([, selector, body]) => [selector.trim(), body]));
}

describe('LibGameNoticeComponent', () => {
    afterEach(() => TestBed.resetTestingModule());

    it('renders every slot, in order, loose content included', () => {
        const { notice } = render();
        const body = notice.querySelector('.lib-game-notice__body')!;
        expect(body.children[0].textContent).toBe('The servers are slow');
        expect(body.children[1].textContent).toBe('Your adventure keeps going.');
        expect(body.textContent).toContain('Loose content');
        expect(notice.querySelector('.lib-game-notice__actions a')?.getAttribute('href')).toBe('/status.html');
    });

    it('says its tone in its role, its live region and its icon', () => {
        const { notice, update } = render();
        const box = () => notice.querySelector('.lib-game-notice__box')!;
        const icon = () => notice.querySelector('.lib-game-notice__icon lib-icon')!.getAttribute('data-icon');
        expect(notice.getAttribute('data-tone')).toBe('warn');
        expect(box().getAttribute('role')).toBe('alert');
        expect(box().getAttribute('aria-live')).toBe('polite');
        expect(icon()).toBe('warning');

        update(host => host.tone.set('error'));
        expect(box().getAttribute('role')).toBe('alert');
        expect(box().getAttribute('aria-live')).toBe('assertive');
        expect(icon()).toBe('error');

        update(host => host.tone.set('info'));
        expect(box().getAttribute('role')).toBe('status');
        expect(icon()).toBe('info');
        expect(notice.querySelector('.lib-game-notice__icon')?.getAttribute('aria-hidden')).toBe('true');
    });

    it('offers a dismiss game button only when dismissible, named, and emitting dismissed', () => {
        const { fixture, notice, update } = render();
        expect(notice.querySelector('.lib-game-notice__dismiss')).toBeNull();

        update(host => host.dismissible.set(true));
        const button = notice.querySelector<HTMLButtonElement>('.lib-game-notice__dismiss')!;
        expect(button.classList).toContain('lib-game-btn');
        expect(button.getAttribute('type')).toBe('button');
        // The library's own English when the app names nothing.
        expect(button.getAttribute('aria-label')).toBeTruthy();

        update(host => host.label.set('Hide this notice'));
        expect(button.getAttribute('aria-label')).toBe('Hide this notice');

        button.click();
        expect(fixture.componentInstance.dismissals).toBe(1);
    });

    it('states its own panel, text color and font, so it reads with no themed page around it', () => {
        const css = rules();
        const host = css.get('.lib-game-notice') ?? '';
        const box = css.get('.lib-game-notice__box') ?? '';
        expect(host).toMatch(/color:\s*var\(--lib-game-notice-color,/);
        expect(host).toMatch(/font-family:\s*var\(--lib-game-notice-font-family,/);
        expect(box).toMatch(/background:\s*var\(--lib-game-notice-bg,\s*var\(--lib-game-menu-bg,\s*#0b1633\)\)/);
    });

    it('lets clicks through its box, never through its actions or the dismiss button', () => {
        const css = rules();
        expect(css.get('.lib-game-notice__box')).toMatch(/pointer-events:\s*none/);
        const actions = [...css].find(([selector]) => selector.includes('[libGameNoticeAction]') && selector.includes('.lib-game-notice__dismiss'));
        expect(actions?.[1]).toMatch(/pointer-events:\s*auto/);
        // A 24 CSS px floor on both (WCAG 2.5.8).
        expect(actions?.[1]).toMatch(/min-block-size:\s*max\(24px/);
    });

    it('holds its default accents to 4.5:1 on its default panel (WCAG 1.4.3)', () => {
        const hex = (value: string) => [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16) / 255);
        const lum = (value: string) => {
            const [r, g, b] = hex(value).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
            return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const ratio = (a: string, b: string) => {
            const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
            return (hi + 0.05) / (lo + 0.05);
        };
        const css = [...rules().values()].join('\n');
        const panel = /--lib-game-menu-bg,\s*(#[0-9a-f]{6})/.exec(css)![1];
        const accents = [...css.matchAll(/--lib-game-notice-accent-(?:info|warn|error),\s*(#[0-9a-f]{6})/g)].map(([, v]) => v);
        expect(accents).toHaveLength(3);
        for (const color of [...accents, '#ffffff']) expect(ratio(color, panel), color).toBeGreaterThanOrEqual(4.5);
    });
});
