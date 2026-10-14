import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The day amounts' inks, measured against every cell background they land on,
 * in all four palettes the library generates (light, dark, and the
 * high-contrast variant of each). Reads the shipped palette and stylesheet,
 * so a regenerated theme is re-measured rather than re-approved.
 *
 * Finding that shaped the stylesheet (2026-09-24): `--ui-success` /
 * `--ui-error` clear 4.5:1 on the default, hover and today cells everywhere,
 * but on the selected fill (`--ui-secondary-container`) they fall to
 * ≈1.1–1.6:1 in high contrast. So a selected day draws its amounts as chips
 * in the role's container pair, and that pair is what is measured there.
 */

const PALETTE = readFileSync(
    join(__dirname, '../../../styles/themes/_generated-colors.scss'),
    'utf8',
);
const SCSS = readFileSync(join(__dirname, 'lib-grid-calendar.component.scss'), 'utf8');

function channel(value: number): number {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
    const h = hex.replace('#', '');
    const [r, g, b] = [0, 2, 4].map(i => Number.parseInt(h.slice(i, i + 2), 16));
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a: string, b: string): number {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
}

/** One `@mixin colors-<mode>()` block as role → hex. */
function palette(mode: string): Map<string, string> {
    const block = PALETTE.match(new RegExp(`@mixin colors-${mode}\\(\\)\\s*\\{([\\s\\S]*?)\\n\\}`));
    if (!block) throw new Error(`_generated-colors.scss has no colors-${mode} mixin`);
    return new Map(
        [...block[1].matchAll(/--ui-([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map(([, role, hex]) => [
            role,
            hex,
        ]),
    );
}

/** The dark modes paint the cell with surface-container (`:host-context(.dark)`). */
const MODES = [
    { mode: 'light', cell: 'surface-container-lowest' },
    { mode: 'dark', cell: 'surface-container' },
    { mode: 'light-hc', cell: 'surface-container-lowest' },
    { mode: 'dark-hc', cell: 'surface-container' },
];

/** [ink, background, where] — every pairing the stylesheet can produce. */
function pairs(cell: string): [string, string, string][] {
    return [
        ['success', cell, 'inflow on the day cell'],
        ['error', cell, 'outflow on the day cell'],
        ['success', 'surface-container-high', 'inflow on a hovered cell'],
        ['error', 'surface-container-high', 'outflow on a hovered cell'],
        ['on-primary', 'primary', 'any amount on today'],
        ['on-success-container', 'success-container', 'inflow chip on a selected cell'],
        ['on-error-container', 'error-container', 'outflow chip on a selected cell'],
    ];
}

describe('grid calendar amounts — contrast', () => {
    describe.each(MODES)('$mode', ({ mode, cell }) => {
        const roles = palette(mode);

        it.each(pairs(cell))('%s on %s (%s) clears 4.5:1', (ink, background) => {
            const fg = roles.get(ink);
            const bg = roles.get(background);
            expect(fg && bg, `${mode} palette lacks ${ink} or ${background}`).toBeTruthy();
            expect(Number(contrast(fg!, bg!).toFixed(2))).toBeGreaterThanOrEqual(4.5);
        });
    });

    it('gives selected cells the container chips, since the plain inks fail there', () => {
        const hc = palette('light-hc');
        expect(contrast(hc.get('success')!, hc.get('secondary-container')!)).toBeLessThan(4.5);
        expect(SCSS).toMatch(
            /\.day-selected:not\(\.day-today\):not\(\.day-all-projected\) \.day-button \{[\s\S]*?var\(--ui-on-success-container\)[\s\S]*?var\(--ui-on-error-container\)/,
        );
    });
});

describe('grid calendar selection decoration — contrast', () => {
    describe.each(MODES)('$mode', ({ mode, cell }) => {
        const roles = palette(mode);
        it.each([cell, 'surface-container-high'])(
            'keeps the unselected box edge visible on %s',
            background => {
                expect(
                    contrast(roles.get('outline')!, roles.get(background)!),
                ).toBeGreaterThanOrEqual(3);
            },
        );
        it('uses the selected fill’s paired foreground for its edge', () => {
            expect(
                contrast(roles.get('on-secondary-container')!, roles.get('secondary-container')!),
            ).toBeGreaterThanOrEqual(3);
            expect(SCSS).toMatch(
                /\.day-selected:not\(\.day-today\) & \{\s*border-color: var\(--calendar-selected-color\)/,
            );
        });
        it('keeps the filled mark and today edge visible', () => {
            expect(
                contrast(roles.get('on-primary')!, roles.get('primary')!),
            ).toBeGreaterThanOrEqual(3);
            expect(SCSS).toMatch(/\.day-today & \{\s*border-color: var\(--calendar-today-color\)/);
        });
    });
});
