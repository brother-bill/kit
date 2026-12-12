import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { LIB_GAME_COUNT_MAX, LibGameCountComponent, libGameCountText } from './lib-game-count.component';

describe('libGameCountText', () => {
    it('is the count, nothing at 0, below 0 or for a non-finite value, and a cap above LIB_GAME_COUNT_MAX', () => {
        expect(libGameCountText(0)).toBe('');
        expect(libGameCountText(-1)).toBe('');
        expect(libGameCountText(Number.NaN)).toBe('');
        expect(libGameCountText(Number.POSITIVE_INFINITY)).toBe('');
        expect(libGameCountText(1)).toBe('1');
        expect(libGameCountText(LIB_GAME_COUNT_MAX)).toBe(String(LIB_GAME_COUNT_MAX));
        expect(libGameCountText(LIB_GAME_COUNT_MAX + 1)).toBe(`${LIB_GAME_COUNT_MAX}+`);
    });

    it('caps at 99+, whole numbers only', () => {
        expect(LIB_GAME_COUNT_MAX).toBe(99);
        expect(libGameCountText(9)).toBe('9');
        expect(libGameCountText(10)).toBe('10');
        expect(libGameCountText(99)).toBe('99');
        expect(libGameCountText(100)).toBe('99+');
        expect(libGameCountText(12345)).toBe('99+');
        expect(libGameCountText(2.7)).toBe('2');
    });
});

@Component({
    standalone: true,
    imports: [LibGameCountComponent],
    template: `<button type="button" [attr.aria-label]="'Friends, ' + count() + ' requests waiting'">Friends <lib-game-count [count]="count()" /></button>`,
})
class HostComponent {
    readonly count = signal(3);
}

@Component({
    standalone: true,
    imports: [LibGameCountComponent],
    template: `<lib-game-count count="7" />`,
})
class AttributeHostComponent {}

function render() {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const host = root.querySelector<HTMLElement>('lib-game-count')!;
    const pill = () => host.querySelector('.lib-game-count');
    const set = (count: number) => {
        fixture.componentInstance.count.set(count);
        fixture.detectChanges();
    };
    return { root, host, pill, set };
}

/** The component's compiled CSS, one rule per selector (the emulated-encapsulation attributes stripped). */
function rules(): Map<string, string> {
    const css = (LibGameCountComponent as unknown as { ɵcmp: { styles: string[] } }).ɵcmp.styles
        .join('\n')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\[_nghost-%COMP%\]/g, ':host')
        .replace(/\[_ngcontent-%COMP%\]/g, '');
    return new Map([...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map(([, selector, body]) => [selector.trim(), body]));
}

describe('LibGameCountComponent', () => {
    afterEach(() => TestBed.resetTestingModule());

    it('draws the count as text, hidden from assistive tech (its host names it), and nothing at 0', () => {
        const { host, pill, set } = render();
        expect(host.getAttribute('aria-hidden')).toBe('true');
        expect(pill()?.textContent.trim()).toBe('3');
        set(0);
        expect(pill()).toBeNull();
        set(-4);
        expect(pill()).toBeNull();
        set(12);
        expect(pill()?.textContent.trim()).toBe('12');
    });

    it('shows 99+ past the cap while the host button keeps the exact count in its name', () => {
        const { root, host, pill, set } = render();
        set(150);
        expect(pill()?.textContent.trim()).toBe('99+');
        expect(root.querySelector('button')?.getAttribute('aria-label')).toBe('Friends, 150 requests waiting');
        // The badge adds nothing to the name: it is hidden, and the host names itself.
        expect(host.getAttribute('aria-hidden')).toBe('true');
    });

    it('takes a static attribute as a number', () => {
        const fixture = TestBed.createComponent(AttributeHostComponent);
        fixture.detectChanges();
        expect((fixture.nativeElement as HTMLElement).querySelector('.lib-game-count')?.textContent.trim()).toBe('7');
    });
});

describe('LibGameCountComponent styles', () => {
    const pill = rules().get('.lib-game-count') ?? '';

    it('is a framed pill in the --lib-game-count-* tokens, never a bare color', () => {
        expect(pill).toMatch(/border-radius:\s*999px;/);
        expect(pill).toMatch(/background:\s*var\(--lib-game-count-bg, #[0-9a-f]{6}\);/);
        expect(pill).toMatch(/color:\s*var\(--lib-game-count-color, #[0-9a-f]{6}\);/);
        expect(pill).toMatch(/border:\s*max\(1px, [0-9.]+em\) solid var\(--lib-game-count-border-color, #[0-9a-f]{6}\);/);
    });

    it('sizes in em off its host, floored at the text-floor token, with an explicit line box', () => {
        expect(pill).toMatch(/font-size:\s*max\(var\(--lib-game-count-text-floor, 12px\), [0-9.]+em\);/);
        expect(pill).toMatch(/line-height:\s*1;/);
        // Real px only as floors (the 1px frame, the text floor) and the pill's round end.
        const lengths = pill.replace(/max\(1px,|--lib-game-count-text-floor, 12px|999px/g, '');
        expect(lengths).not.toMatch(/\d+px/);
    });

    it('lets the host place it, and never takes a pointer', () => {
        const host = rules().get(':host') ?? '';
        expect(host).toMatch(/display:\s*inline-flex;/);
        expect(host).toMatch(/pointer-events:\s*none;/);
    });

    it('its default numerals hold 4.5:1 on its default fill, and the frame 3:1', () => {
        const hex = (token: string) => new RegExp(`var\\(--lib-game-count-${token}, (#[0-9a-f]{6})\\)`).exec(pill)?.[1] ?? '';
        expect(contrast(hex('color'), hex('bg'))).toBeGreaterThanOrEqual(4.5);
        expect(contrast(hex('border-color'), hex('bg'))).toBeGreaterThanOrEqual(3);
    });
});

/** WCAG 2.x contrast ratio of two `#rrggbb` colors. */
function contrast(a: string, b: string): number {
    const luminance = (hex: string) => {
        const [r, g, bl] = [1, 3, 5].map(i => {
            const c = parseInt(hex.slice(i, i + 2), 16) / 255;
            return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
    };
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
}
