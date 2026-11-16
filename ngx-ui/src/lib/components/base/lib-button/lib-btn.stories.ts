import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibBtnDirective } from './lib-btn.directive';

/**
 * `libBtn` is an attribute directive applied to a native `<button>`, so it stays
 * accessible by default. `libBtn` selects the color variant; `appearance` selects
 * the visual treatment.
 */
const meta: Meta<LibBtnDirective> = {
    title: 'Base/Button',
    decorators: [moduleMetadata({ imports: [LibBtnDirective] })],
    tags: ['autodocs'],
    argTypes: {
        libBtn: {
            control: 'inline-radio',
            options: ['primary', 'secondary', 'tertiary', 'warn', 'neutral'],
            description: 'Color variant',
        },
        appearance: {
            control: 'select',
            options: ['text', 'filled', 'outlined', 'elevated', 'tonal'],
            description: 'Visual treatment',
        },
        size: {
            control: 'inline-radio',
            options: ['md', 'sm'],
            description: 'Density — sm for dense surfaces (rows, toolbars)',
        },
    },
    args: { libBtn: 'primary', appearance: 'filled', size: 'md' },
    render: (args) => ({
        props: args,
        template: `<button [libBtn]="libBtn" [appearance]="appearance" [size]="size">Button</button>`,
    }),
};

export default meta;
type Story = StoryObj<LibBtnDirective>;

export const Filled: Story = {};
export const Outlined: Story = { args: { appearance: 'outlined' } };
export const Warn: Story = { args: { libBtn: 'warn', appearance: 'filled' } };

/**
 * Dense variant. Same color and appearance API — only the control shrinks, so a
 * row of them does not dominate the row they sit in.
 */
export const Small: Story = {
    args: { size: 'sm' },
    render: (args) => ({
        props: args,
        template: `
            <div style="display:flex;gap:8px;align-items:center">
                <button [libBtn]="libBtn" appearance="outlined" [size]="size">Approve</button>
                <button libBtn="neutral" appearance="text" [size]="size">Cancel</button>
                <button libBtn="warn" appearance="outlined" [size]="size">Delete</button>
            </div>
        `,
    }),
};

/**
 * `--lib-btn-radius` reshapes every non-circular button — both densities and
 * the FABs — while icon buttons stay circles. Unset, each keeps its own
 * radius, `max(<px>, <rem>)` like the height so pills stay round as the box
 * scales: 20/14/16px at scale 1. Asserted in a real browser because jsdom does not
 * resolve `var()`; the themed host is not a look, so no VRT baseline.
 */
export const ShapeTokens: Story = {
    parameters: { playGate: true, vrt: { disable: true } },
    render: () => ({
        template: `
            <div style="display:flex;gap:8px;align-items:center">
                <button libBtn appearance="filled" class="default-md">Default</button>
                <button libBtn appearance="filled" size="sm" class="default-sm">Default</button>
                <button libBtn appearance="fab" class="default-fab" aria-label="Default FAB">+</button>
            </div>
            <div style="display:flex;gap:8px;align-items:center;--lib-btn-radius:3px">
                <button libBtn appearance="filled" class="themed-md">Themed</button>
                <button libBtn appearance="filled" size="sm" class="themed-sm">Themed</button>
                <button libBtn appearance="fab" class="themed-fab" aria-label="Themed FAB">+</button>
                <button libBtn appearance="icon" class="themed-icon" aria-label="Themed icon">+</button>
            </div>
        `,
    }),
    play: async ({ canvasElement }) => {
        const { expect } = await import('storybook/test');
        const radius = (cls: string) =>
            getComputedStyle(canvasElement.querySelector(`.${cls}`)!).borderTopLeftRadius;
        // The retro look squares every button, the shape token and the icon
        // circle included: its 0px `--button-radius` is applied `!important`
        // on purpose (themes/_retro.scss: pixel corners ARE the look). The
        // theme matrix runs this story there too.
        if (document.documentElement.classList.contains('look-retro')) {
            for (const cls of ['default-md', 'default-sm', 'default-fab', 'themed-md', 'themed-sm', 'themed-fab', 'themed-icon']) {
                await expect(radius(cls)).toBe('0px');
            }
            return;
        }
        // The defaults are `max(<px>, <px/16 rem>)`: the px figure at UI scale
        // 1, growing with the root font past it (VRT also runs at 1.25).
        const rootPx = parseFloat(getComputedStyle(document.documentElement).fontSize);
        const scaled = (px: number) => Math.max(px, (px / 16) * rootPx);
        await expect(parseFloat(radius('default-md'))).toBeCloseTo(scaled(20), 2);
        await expect(parseFloat(radius('default-sm'))).toBeCloseTo(scaled(14), 2);
        await expect(parseFloat(radius('default-fab'))).toBeCloseTo(scaled(16), 2);
        await expect(radius('themed-md')).toBe('3px');
        await expect(radius('themed-sm')).toBe('3px');
        await expect(radius('themed-fab')).toBe('3px');
        await expect(radius('themed-icon')).toBe('50%');
    },
};
