import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import {
    LibCardComponent,
    LibCardActionsComponent,
    LibCardContentComponent,
    LibCardHeaderComponent,
    LibCardSubtitleComponent,
    LibCardTitleComponent,
} from './lib-card.component';

const meta: Meta<LibCardComponent> = {
    title: 'Base/Card',
    component: LibCardComponent,
    tags: ['autodocs'],
    decorators: [
        moduleMetadata({
            imports: [
                LibCardHeaderComponent,
                LibCardTitleComponent,
                LibCardSubtitleComponent,
                LibCardContentComponent,
                LibCardActionsComponent,
            ],
        }),
    ],
    argTypes: {
        appearance: {
            control: 'inline-radio',
            options: ['outlined', 'raised', 'filled'],
            description: 'Card appearance style',
        },
        frosted: { control: 'boolean', description: 'Frosted-glass backdrop blur' },
    },
    args: { appearance: 'outlined', frosted: false },
    render: (args) => ({
        props: args,
        template: `
            <lib-card [appearance]="appearance" [frosted]="frosted" style="max-width: 320px;">
                <lib-card-header>
                    <lib-card-title>Card title</lib-card-title>
                    <lib-card-subtitle>Supporting subtitle</lib-card-subtitle>
                </lib-card-header>
                <lib-card-content>
                    A themed ngx-ui card rendered in a real browser by Storybook.
                </lib-card-content>
            </lib-card>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibCardComponent>;

export const Outlined: Story = {};
export const Raised: Story = { args: { appearance: 'raised' } };
export const Filled: Story = { args: { appearance: 'filled' } };

/**
 * `--lib-card-radius` and `--lib-card-shadow` reshape a card from any
 * ancestor; unset, each appearance keeps today's corner and shadow. Asserted
 * in a real browser because jsdom does not resolve `var()`; the themed host
 * is not a look, so no VRT baseline.
 */
export const ShapeTokens: Story = {
    parameters: { playGate: true, vrt: { disable: true } },
    render: () => ({
        template: `
            <div style="display:grid;gap:16px;max-width:320px">
                <lib-card class="default-outlined"><lib-card-content>Default</lib-card-content></lib-card>
                <lib-card appearance="raised" class="default-raised"><lib-card-content>Default raised</lib-card-content></lib-card>
                <div style="--lib-card-radius:0px;--lib-card-shadow:4px 4px 0px 0px rgb(0, 0, 0)">
                    <lib-card class="themed-outlined"><lib-card-content>Themed</lib-card-content></lib-card>
                    <lib-card appearance="raised" class="themed-raised"><lib-card-content>Themed raised</lib-card-content></lib-card>
                </div>
            </div>
        `,
    }),
    play: async ({ canvasElement }) => {
        const { expect } = await import('storybook/test');
        const style = (cls: string) => getComputedStyle(canvasElement.querySelector(`.${cls}`)!);
        await expect(style('default-outlined').borderTopLeftRadius).toBe('12px');
        await expect(style('default-outlined').boxShadow).toBe('none');
        await expect(style('default-raised').boxShadow).toContain('0px 1px 2px 0px');
        for (const cls of ['themed-outlined', 'themed-raised']) {
            await expect(style(cls).borderTopLeftRadius).toBe('0px');
            await expect(style(cls).boxShadow).toBe('rgb(0, 0, 0) 4px 4px 0px 0px');
        }
    },
};
