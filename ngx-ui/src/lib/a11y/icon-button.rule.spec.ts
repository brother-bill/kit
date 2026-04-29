import { describe, it, expect } from 'vitest';
import { iconButtonRule } from './icon-button.rule';

function makeButton(html: string): HTMLButtonElement {
    const wrap = document.createElement('div');
    wrap.innerHTML = html;
    return wrap.firstElementChild as HTMLButtonElement;
}

describe('iconButtonRule', () => {
    it('flags an icon-only button without aria-label', () => {
        const btn = makeButton(
            `<button mat-icon-button><mat-icon>delete</mat-icon></button>`,
        );
        const result = iconButtonRule.validate(btn);
        expect(result).not.toBeNull();
        expect(result!.severity).toBe('error');
        expect(result!.message).toContain('accessible label');
    });

    it('passes a button with aria-label set', () => {
        const btn = makeButton(
            `<button mat-icon-button aria-label="Delete"><mat-icon>delete</mat-icon></button>`,
        );
        expect(iconButtonRule.validate(btn)).toBeNull();
    });

    it('passes a button with aria-labelledby set', () => {
        const btn = makeButton(
            `<button mat-icon-button aria-labelledby="some-id"><mat-icon>delete</mat-icon></button>`,
        );
        expect(iconButtonRule.validate(btn)).toBeNull();
    });

    it('passes a button with title set', () => {
        const btn = makeButton(
            `<button mat-icon-button title="Delete item"><mat-icon>delete</mat-icon></button>`,
        );
        expect(iconButtonRule.validate(btn)).toBeNull();
    });

    it('passes a button with visible text alongside the icon', () => {
        const btn = makeButton(
            `<button mat-icon-button><mat-icon>delete</mat-icon> Delete</button>`,
        );
        expect(iconButtonRule.validate(btn)).toBeNull();
    });
});
