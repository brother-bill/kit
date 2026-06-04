import { describe, it, expect } from 'vitest';
import { iconButtonRule } from './icon-button.rule';

function makeButton(html: string): HTMLButtonElement {
    const wrap = document.createElement('div');
    wrap.innerHTML = html;
    return wrap.firstElementChild as HTMLButtonElement;
}

describe('iconButtonRule', () => {
    it('flags an icon-only button without aria-label', () => {
        const btn = makeButton(`<button libBtn="neutral" appearance="icon"><lib-icon name="delete" /></button>`);
        const result = iconButtonRule.validate(btn);
        expect(result).not.toBeNull();
        expect(result!.severity).toBe('error');
        expect(result!.message).toContain('accessible label');
    });

    it('passes a button with aria-label set', () => {
        const btn = makeButton(
            `<button libBtn="neutral" appearance="icon" aria-label="Delete"><lib-icon name="delete" /></button>`,
        );
        expect(iconButtonRule.validate(btn)).toBeNull();
    });

    it('passes a button with aria-labelledby set', () => {
        const btn = makeButton(
            `<button libBtn="neutral" appearance="icon" aria-labelledby="some-id"><lib-icon name="delete" /></button>`,
        );
        expect(iconButtonRule.validate(btn)).toBeNull();
    });

    it('passes a button with title set', () => {
        const btn = makeButton(
            `<button libBtn="neutral" appearance="icon" title="Delete item"><lib-icon name="delete" /></button>`,
        );
        expect(iconButtonRule.validate(btn)).toBeNull();
    });

    it('passes a button with visible text alongside the icon', () => {
        // Explicit closing tag: the browser's innerHTML parser ignores self-closing
        // on custom elements, which would otherwise swallow the trailing text node.
        const btn = makeButton(
            `<button libBtn="neutral" appearance="icon"><lib-icon name="delete"></lib-icon> Delete</button>`,
        );
        expect(iconButtonRule.validate(btn)).toBeNull();
    });
});
