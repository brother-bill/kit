import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibTabsComponent, LibTabComponent } from './lib-tabs.component';

/**
 * `lib-tabs` is an ARIA `tablist`/`tab`/`tabpanel` group with roving-tabindex
 * arrow-key navigation and a two-way `[(selectedIndex)]`. Each `lib-tab` projects
 * its body into a deferred template, so only the active panel is in the DOM.
 */
const meta: Meta<LibTabsComponent> = {
    title: 'Base/Tabs',
    component: LibTabsComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [LibTabsComponent, LibTabComponent] })],
    argTypes: {
        // The public input alias is `selectedIndex`; the class property is `selectedIndexInput`.
        selectedIndexInput: { control: 'number', description: 'Active tab index (two-way)' },
    },
    args: { selectedIndexInput: 0 },
    render: (args) => ({
        props: args,
        template: `
            <lib-tabs [selectedIndex]="selectedIndexInput" style="max-width: 480px;">
                <lib-tab label="Overview">
                    <p style="padding: 1rem;">Account overview and recent activity.</p>
                </lib-tab>
                <lib-tab label="Transactions">
                    <p style="padding: 1rem;">A table of transactions would render here.</p>
                </lib-tab>
                <lib-tab label="Settings">
                    <p style="padding: 1rem;">Per-account settings.</p>
                </lib-tab>
            </lib-tabs>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibTabsComponent>;

export const Default: Story = {};

export const SecondTabActive: Story = { args: { selectedIndexInput: 1 } };

/**
 * `--lib-tabs-indicator-radius` rounds the active tab's underline; unset it
 * stays square. Asserted in a real browser because jsdom does not resolve
 * `var()`; the themed host is not a look, so no VRT baseline.
 */
export const ShapeTokens: Story = {
    parameters: { playGate: true, vrt: { disable: true } },
    render: () => ({
        template: `
            <button type="button" class="focus-start" style="min-width:24px;min-height:24px">Start keyboard check</button>
            <lib-tabs class="default-tabs" style="max-width: 480px;">
                <lib-tab label="Overview"><p>Overview</p></lib-tab>
                <lib-tab label="Settings"><p>Settings</p></lib-tab>
            </lib-tabs>
            <button type="button" class="themed-focus-start" style="min-width:24px;min-height:24px">Start themed keyboard check</button>
            <div style="--lib-tabs-indicator-radius:1px;--lib-tabs-focus-radius:7px">
                <lib-tabs class="themed-tabs" style="max-width: 480px;">
                    <lib-tab label="Overview"><p>Overview</p></lib-tab>
                    <lib-tab label="Settings"><p>Settings</p></lib-tab>
                </lib-tabs>
            </div>
        `,
    }),
    play: async ({ canvasElement }) => {
        const { expect, userEvent, waitFor } = await import('storybook/test');
        const retro = document.documentElement.classList.contains('look-retro');
        const focus = retro
            ? { radius: '0px', style: 'dashed', offset: '2px' }
            : { radius: '4px', style: 'solid', offset: '-2px' };
        const assertFocusOutline = async (tab: HTMLElement) => {
            const style = getComputedStyle(tab);
            await expect(style.outlineWidth).toBe('2px');
            await expect(style.outlineStyle).toBe(focus.style);
            await expect(style.outlineOffset).toBe(focus.offset);
            await expect(style.outlineColor).toBe(style.color);
        };
        const indicatorRadius = (cls: string) => {
            const tab = canvasElement.querySelector(`.${cls} .lib-tabs__tab.is-active`)!;
            return getComputedStyle(tab, '::after').borderTopLeftRadius;
        };
        await waitFor(() => expect(canvasElement.querySelector('.themed-tabs .is-active')).toBeTruthy());
        await expect(indicatorRadius('default-tabs')).toBe('0px');
        await expect(indicatorRadius('themed-tabs')).toBe('1px');
        await userEvent.click(canvasElement.querySelector<HTMLButtonElement>('.focus-start')!);
        await userEvent.tab();
        const defaultTab = canvasElement.querySelector<HTMLElement>('.default-tabs .is-active')!;
        await expect(defaultTab).toHaveFocus();
        await expect(defaultTab.matches(':focus-visible')).toBe(true);
        await expect(getComputedStyle(defaultTab).borderTopLeftRadius).toBe(focus.radius);
        await assertFocusOutline(defaultTab);
        await userEvent.keyboard('{ArrowRight}');
        await expect(canvasElement.querySelector('.default-tabs .is-active')!).toHaveFocus();
        await userEvent.click(canvasElement.querySelector<HTMLButtonElement>('.themed-focus-start')!);
        await userEvent.tab();
        const themedTab = canvasElement.querySelector<HTMLElement>('.themed-tabs .is-active')!;
        await expect(themedTab).toHaveFocus();
        await expect(themedTab.matches(':focus-visible')).toBe(true);
        await expect(getComputedStyle(themedTab).borderTopLeftRadius).toBe('7px');
        await assertFocusOutline(themedTab);
        await expect(indicatorRadius('themed-tabs')).toBe('1px');
    },
};
