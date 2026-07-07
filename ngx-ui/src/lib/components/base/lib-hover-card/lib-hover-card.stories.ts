import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibHoverCardComponent, LibHoverCardTriggerDirective } from './lib-hover-card.component';
import { LibBtnDirective } from '../lib-button/lib-btn.directive';

/**
 * `lib-hover-card` is a WCAG 1.4.13-compliant rich hover/focus card: opens on
 * trigger hover *and* focus, the content is hoverable, Escape dismisses it
 * without moving focus, and click/Enter pins it (persistent + focusable
 * actions) so hover is never the only route to anything.
 */
const meta: Meta<LibHoverCardComponent> = {
    title: 'Base/Hover Card',
    component: LibHoverCardComponent,
    tags: ['autodocs'],
    decorators: [
        moduleMetadata({ imports: [LibHoverCardTriggerDirective, LibBtnDirective] }),
    ],
    render: () => ({
        template: `
            <div style="padding: 2rem;">
                <button type="button" libBtn appearance="outlined" [libHoverCardTrigger]="card">
                    Groceries
                </button>
                <lib-hover-card #card ariaLabel="Groceries details">
                    <div style="display: flex; flex-direction: column; gap: 0.5rem;">
                        <strong>Groceries</strong>
                        <span>$412 of $500 cap</span>
                        <button type="button" libBtn appearance="text" class="card-action">Set cap</button>
                    </div>
                </lib-hover-card>
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibHoverCardComponent>;

export const Default: Story = {};

/**
 * Focus opens the card; Escape dismisses it without moving focus off the
 * trigger; click pins it and moves focus to the card's first action.
 */
export const FocusEscapeAndPin: Story = {
    play: async ({ canvasElement }) => {
        const { expect, waitFor, userEvent } = await import('storybook/test');
        const trigger = canvasElement.querySelector<HTMLButtonElement>('[libhovercardtrigger]')
            ?? canvasElement.querySelector('button')!;
        const openPanel = () =>
            document.querySelector<HTMLElement>('.lib-hover-card__panel--open');

        // Focus opens.
        trigger.focus();
        await waitFor(() => expect(openPanel()).toBeTruthy(), { timeout: 3000 });
        await expect(trigger.getAttribute('aria-expanded')).toBe('true');

        // Escape dismisses (CDK dispatcher checks keyCode) — focus stays put.
        (document.activeElement ?? document.body).dispatchEvent(
            new KeyboardEvent('keydown', {
                key: 'Escape',
                code: 'Escape',
                keyCode: 27,
                bubbles: true,
                cancelable: true,
            } as KeyboardEventInit),
        );
        await waitFor(() => expect(openPanel()).toBeFalsy(), { timeout: 3000 });

        // Click pins: card persists and its action takes focus.
        await userEvent.click(trigger);
        await waitFor(() => expect(openPanel()).toBeTruthy(), { timeout: 3000 });
        await waitFor(
            () =>
                expect(
                    document.activeElement?.classList.contains('card-action'),
                ).toBe(true),
            { timeout: 3000 },
        );
    },
};
