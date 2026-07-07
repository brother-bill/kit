import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { Toolbar, ToolbarWidget } from '@angular/aria/toolbar';
import { LibIconRailComponent } from './lib-icon-rail.component';
import { LibIconComponent } from '../lib-icon/lib-icon.component';

/**
 * `lib-icon-rail` is the scroll-snap carousel chrome: a horizontal viewport
 * with prev/next buttons that appear only on overflow and disable at the
 * edges (never swipe-only — WCAG 2.1.1/2.5.7). Item keyboard semantics come
 * from the call site (here: Angular Aria `ngToolbar` roving tabindex).
 */
const meta: Meta<LibIconRailComponent> = {
    title: 'Base/Icon Rail',
    component: LibIconRailComponent,
    tags: ['autodocs'],
    decorators: [
        moduleMetadata({ imports: [Toolbar, ToolbarWidget, LibIconComponent] }),
    ],
    render: () => ({
        props: {
            items: Array.from({ length: 14 }, (_v, i) => ({
                id: 'cat-' + i,
                label: 'Category ' + (i + 1),
            })),
        },
        template: `
            <div style="max-width: 480px;">
                <lib-icon-rail prevLabel="Scroll backward" nextLabel="Scroll forward">
                    <div ngToolbar aria-label="Categories" style="display: flex; gap: 0.5rem;">
                        @for (item of items; track item.id) {
                            <button
                                type="button"
                                ngToolbarWidget
                                [value]="item.id"
                                style="display: inline-flex; flex-direction: column; align-items: center; gap: 4px; padding: 8px 12px; border: 1px solid var(--ui-outline-variant); border-radius: 12px; background: var(--ui-surface-container); color: var(--ui-on-surface); cursor: pointer; white-space: nowrap;">
                                <lib-icon name="category" />
                                <span style="font-size: 0.75rem;">{{ item.label }}</span>
                            </button>
                        }
                    </div>
                </lib-icon-rail>
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibIconRailComponent>;

export const Default: Story = {};

/** Nav buttons appear on overflow, disable at edges, and actually scroll. */
export const ScrollButtons: Story = {
    // The play test races the smooth scroll, so the final scroll offset is
    // non-deterministic — appearance is covered by Default.
    parameters: { vrt: { disable: true } },
    play: async ({ canvasElement }) => {
        const { expect, waitFor, userEvent } = await import('storybook/test');
        await waitFor(
            () =>
                expect(
                    canvasElement.querySelector('.lib-icon-rail__nav--next'),
                ).toBeTruthy(),
            { timeout: 3000 },
        );
        const prev = canvasElement.querySelector<HTMLButtonElement>('.lib-icon-rail__nav--prev')!;
        const next = canvasElement.querySelector<HTMLButtonElement>('.lib-icon-rail__nav--next')!;
        const viewport = canvasElement.querySelector<HTMLElement>('.lib-icon-rail__viewport')!;

        await expect(prev.disabled).toBe(true);
        await expect(next.disabled).toBe(false);

        await userEvent.click(next);
        await waitFor(() => expect(viewport.scrollLeft).toBeGreaterThan(0), { timeout: 3000 });
        await waitFor(() => expect(prev.disabled).toBe(false), { timeout: 3000 });
    },
};
