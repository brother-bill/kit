import type { Decorator, Meta, StoryObj } from '@storybook/angular';
import { applicationConfig, moduleMetadata } from '@storybook/angular';
import {
    LIB_UI_SCALE_STORAGE_KEY,
    provideUiScale,
} from '../../../services/ui-scale/lib-ui-scale.service';
import { LibMemoryStorage } from '../../../storage/lib-storage';
import { fluidUiScale } from '../../../services/ui-scale/ui-scale-curve';
import { LibUiScaleControlComponent } from './lib-ui-scale-control.component';

/**
 * `lib-ui-scale-control` is the shared settings control for high-DPI scaling:
 * five presets (87.5% to 150%, with 100% labeled "Default") bound to
 * `LibUiScaleService.preference`, and the effective size underneath. It is a
 * `radiogroup` named by its visible caption; Tab reaches every option,
 * Space/Enter selects, the arrow keys and Home/End move and select.
 *
 * Each story bootstraps `provideUiScale()` with an in-memory storage seeded
 * from `parameters.uiScalePreference` and `applyToDocument: false`: the
 * Storybook **UI scale** toolbar global stays the one writer of
 * `--lib-ui-scale` on the root, so a selection here changes the control's own
 * readout and nothing else, and VRT stays deterministic.
 */
const withUiScale: Decorator = (storyFn, context) => {
    const initial = (context.parameters['uiScalePreference'] as number | undefined) ?? 1;
    // A fresh storage per render: a preference a play function sets cannot
    // leak into the next story.
    const storage = new LibMemoryStorage();
    storage.setItem(LIB_UI_SCALE_STORAGE_KEY, String(initial));
    return applicationConfig({
        providers: [provideUiScale({ applyToDocument: false, storage })],
    })(storyFn, context);
};

const meta: Meta<LibUiScaleControlComponent> = {
    title: 'Patterns/UI Scale Control',
    component: LibUiScaleControlComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [LibUiScaleControlComponent] }), withUiScale],
    argTypes: {
        label: { control: 'text', description: 'Visible caption and accessible name of the group' },
        defaultOptionLabel: { control: 'text', description: 'Label of the 100% preset' },
        effectiveLabel: { control: 'text', description: 'Caption before the effective size' },
        showEffective: { control: 'boolean', description: 'Show the effective size under the options' },
        presets: { control: false, description: 'Multipliers offered; defaults to the five presets' },
    },
    args: {
        label: 'Text size',
        defaultOptionLabel: 'Default',
        effectiveLabel: 'Current size',
        showEffective: true,
    },
    render: (args) => ({
        props: args,
        template: `
            <lib-ui-scale-control
                [label]="label"
                [defaultOptionLabel]="defaultOptionLabel"
                [effectiveLabel]="effectiveLabel"
                [showEffective]="showEffective" />
        `,
    }),
};

export default meta;
type Story = StoryObj<LibUiScaleControlComponent>;

export const Default: Story = {};

/** A stored preference of 1.25: the 125% preset is checked on load. */
export const Enlarged: Story = { parameters: { uiScalePreference: 1.25 } };

export const WithoutEffectiveSize: Story = { args: { showEffective: false } };

/**
 * The keyboard path: Tab into the group, Enter selects the focused preset,
 * ArrowRight/ArrowLeft move to the adjacent preset and select it, Home/End
 * jump to the ends. The readout follows every selection.
 */
export const Keyboard: Story = {
    parameters: { playGate: true },
    render: (args) => ({
        props: args,
        template: `
            <div style="display:grid;gap:1rem;justify-items:start">
                <button type="button" class="focus-start">Start keyboard check</button>
                <lib-ui-scale-control
                    [label]="label"
                    [defaultOptionLabel]="defaultOptionLabel"
                    [effectiveLabel]="effectiveLabel"
                    [showEffective]="showEffective" />
            </div>
        `,
    }),
    play: async ({ canvasElement }) => {
        const { expect, userEvent, waitFor } = await import('storybook/test');
        const options = Array.from(canvasElement.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
        const readout = canvasElement.querySelector<HTMLElement>('.lib-ui-scale-control__effective')!;
        const checked = () => options.map((option) => option.getAttribute('aria-checked') === 'true');
        const expectReadout = async (preference: number) => {
            const percent = Math.round(preference * fluidUiScale(window.innerWidth) * 100);
            await waitFor(() => expect(readout.textContent.trim()).toBe(`Current size: ${percent}%`));
        };

        const group = canvasElement.querySelector('[role="radiogroup"]')!;
        await expect(group).toHaveAccessibleName('Text size');
        await expect(options[1]).toHaveAccessibleName('Default (100%)');
        await expect(checked()).toEqual([false, true, false, false, false]);

        await userEvent.click(canvasElement.querySelector<HTMLButtonElement>('.focus-start')!);
        await userEvent.tab();
        await expect(options[0]).toHaveFocus();
        await expect(options[0].matches(':focus-visible')).toBe(true);

        // Enter selects the focused preset.
        await userEvent.keyboard('{Enter}');
        await expect(checked()).toEqual([true, false, false, false, false]);
        await expectReadout(0.875);

        // Arrow keys move focus and selection together.
        await userEvent.keyboard('{ArrowRight}');
        await expect(options[1]).toHaveFocus();
        await expect(checked()).toEqual([false, true, false, false, false]);
        await expectReadout(1);

        await userEvent.keyboard('{ArrowRight}{ArrowRight}');
        await expect(options[3]).toHaveFocus();
        await expect(checked()).toEqual([false, false, false, true, false]);
        await expectReadout(1.25);

        await userEvent.keyboard('{ArrowLeft}');
        await expect(options[2]).toHaveFocus();
        await expect(checked()).toEqual([false, false, true, false, false]);
        await expectReadout(1.125);

        await userEvent.keyboard('{End}');
        await expect(options[4]).toHaveFocus();
        await expectReadout(1.5);
        await userEvent.keyboard('{Home}');
        await expect(options[0]).toHaveFocus();
        await expectReadout(0.875);

        // Wraps at either end.
        await userEvent.keyboard('{ArrowLeft}');
        await expect(options[4]).toHaveFocus();
        await expect(checked()).toEqual([false, false, false, false, true]);

        // Leave the control on 125% with a visible focus ring for the snapshot.
        await userEvent.keyboard('{ArrowLeft}');
        await expect(options[3]).toHaveFocus();
        await expect(options[3].matches(':focus-visible')).toBe(true);
        await expectReadout(1.25);
    },
};
