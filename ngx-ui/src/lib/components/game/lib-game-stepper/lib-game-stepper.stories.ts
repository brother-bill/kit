import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibGameStepperComponent } from './lib-game-stepper.component';

const PANEL =
    'background: var(--lib-game-menu-bg, #1a1a2e); color: var(--lib-game-menu-color, #ffffff);' +
    ' padding: 1.5rem; display: inline-grid; gap: 0.75rem;';

/**
 * `lib-game-stepper` is a quantity / number stepper: a minus and a plus
 * (`libGameBtn`) around a `role="spinbutton"` value. Up/Down step by `step`,
 * PageUp/PageDown by `bigStep`, Home/End go to the ends. At an end the
 * button says `aria-disabled` rather than `disabled`, so focus never drops.
 *
 * With `editable` the value is a native numeric field that takes typed
 * digits; an out-of-range or non-numeric entry is corrected on Enter or blur,
 * and the correction is said out loud from a line the field is described by.
 *
 * Best viewed with the **retro** look from the toolbar.
 */
const meta: Meta<LibGameStepperComponent> = {
    title: 'Game/Game Stepper',
    decorators: [moduleMetadata({ imports: [LibGameStepperComponent] })],
    tags: ['autodocs'],
    // No committed VRT baselines yet: they are captured in the canonical
    // container (scripts/vrt-in-container.sh update, or vrt.yml with
    // update_baselines=true), and this opt-out comes off with them.
    parameters: { vrt: { disable: true } },
};

export default meta;
type Story = StoryObj<LibGameStepperComponent>;

/** A bag's "how many": 1 to the stack's size, read as "3 of 12". */
export const Quantity: Story = {
    render: () => ({
        props: { qty: 3 },
        template: `
            <div style="${PANEL}">
                <lib-game-stepper [(value)]="qty" [min]="1" [max]="12" label="How many" valueText="{value} of {max}" />
            </div>
        `,
    }),
};

/** At the lower end: the minus says aria-disabled and stays focusable. */
export const AtMinimum: Story = {
    render: () => ({
        props: { qty: 1 },
        template: `
            <div style="${PANEL}">
                <lib-game-stepper [(value)]="qty" [min]="1" [max]="12" label="How many" />
            </div>
        `,
    }),
};

/** A price the player types: try 0, 99999 or "abc" and press Enter. */
export const EditablePrice: Story = {
    render: () => ({
        props: { price: 250 },
        template: `
            <div style="${PANEL}">
                <lib-game-stepper
                    [(value)]="price"
                    [min]="1"
                    [max]="9999"
                    [bigStep]="100"
                    editable
                    label="Price"
                    valueText="{value} coins" />
            </div>
        `,
    }),
};

/** 200% text: every size is in `em`, so the buttons and the field grow with it. */
export const LargeFont: Story = {
    render: () => ({
        props: { qty: 7 },
        template: `
            <div style="${PANEL} font-size: 200%;">
                <lib-game-stepper [(value)]="qty" [min]="0" [max]="99" editable label="How many" />
            </div>
        `,
    }),
};
