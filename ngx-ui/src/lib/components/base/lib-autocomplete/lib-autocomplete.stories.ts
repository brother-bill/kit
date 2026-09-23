import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import {
    LibAutocompleteComponent,
    LibAutocompleteOptionComponent,
    LibAutocompleteTriggerDirective,
} from './lib-autocomplete.component';
import { LibFormFieldComponent } from '../lib-form-field/lib-form-field.component';
import { LibInputDirective } from '../lib-form-field/lib-input.directive';
import {
    LibLabelComponent,
    LibHintComponent,
    LibPrefixDirective,
} from '../lib-form-field/lib-form-field-parts';
import { LibIconComponent } from '../lib-icon/lib-icon.component';

/**
 * `lib-autocomplete` is a CDK-overlay listbox of projected `lib-autocomplete-option`s,
 * anchored under an `<input libAutocomplete>` trigger. The input lives inside a
 * `lib-form-field` here, so its projected `<lib-label>` provides the accessible name.
 * Focus or type in the field to open the panel (the test-runner exercises the real
 * overlay that jsdom cannot).
 */
const meta: Meta<LibAutocompleteComponent> = {
    title: 'Base/Autocomplete',
    component: LibAutocompleteComponent,
    tags: ['autodocs'],
    decorators: [
        moduleMetadata({
            imports: [
                LibAutocompleteComponent,
                LibAutocompleteOptionComponent,
                LibAutocompleteTriggerDirective,
                LibFormFieldComponent,
                LibInputDirective,
                LibLabelComponent,
                LibHintComponent,
            ],
        }),
    ],
    render: () => ({
        template: `
            <lib-form-field style="width: 320px;">
                <lib-label>Payee</lib-label>
                <input libInput [libAutocomplete]="auto" placeholder="Start typing…" />
                <lib-hint>Focus the field to see suggestions</lib-hint>
            </lib-form-field>
            <lib-autocomplete #auto>
                <lib-autocomplete-option [value]="'amazon'">Amazon</lib-autocomplete-option>
                <lib-autocomplete-option [value]="'apple'">Apple</lib-autocomplete-option>
                <lib-autocomplete-option [value]="'netflix'">Netflix</lib-autocomplete-option>
                <lib-autocomplete-option [value]="'spotify'">Spotify</lib-autocomplete-option>
            </lib-autocomplete>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibAutocompleteComponent>;

export const Default: Story = {};

export const WithDisabledOption: Story = {
    render: () => ({
        template: `
            <lib-form-field style="width: 320px;">
                <lib-label>Payee</lib-label>
                <input libInput [libAutocomplete]="auto" placeholder="Start typing…" />
            </lib-form-field>
            <lib-autocomplete #auto>
                <lib-autocomplete-option [value]="'amazon'">Amazon</lib-autocomplete-option>
                <lib-autocomplete-option [value]="'apple'" [disabled]="true">Apple (blocked)</lib-autocomplete-option>
                <lib-autocomplete-option [value]="'netflix'">Netflix</lib-autocomplete-option>
            </lib-autocomplete>
        `,
    }),
};

/**
 * Owner report: panels opened from a form field sat right of its outlined
 * border (box padding + prefix + gap) and ended short of it. With a prefix
 * icon in the field — the worst case — the open panel's pane must share the
 * box's left edge and width (±1px). The pane is portaled outside
 * `#storybook-root`, so a VRT crop would not show it: the geometry is the
 * assertion, and `playGate` makes it a real gate.
 */
export const FlushWithPrefixedField: Story = {
    parameters: { playGate: true, vrt: { disable: true } },
    render: () => ({
        moduleMetadata: { imports: [LibIconComponent, LibPrefixDirective] },
        template: `
            <lib-form-field style="width: 360px;">
                <lib-icon libPrefix name="search" />
                <lib-label>Payee</lib-label>
                <input libInput [libAutocomplete]="auto" placeholder="Start typing…" />
            </lib-form-field>
            <lib-autocomplete #auto>
                <lib-autocomplete-option [value]="'amazon'">Amazon</lib-autocomplete-option>
                <lib-autocomplete-option [value]="'apple'">Apple</lib-autocomplete-option>
            </lib-autocomplete>
        `,
    }),
    play: async ({ canvasElement }) => {
        const { expect, userEvent, waitFor } = await import('storybook/test');
        await userEvent.click(canvasElement.querySelector<HTMLInputElement>('input')!);
        await waitFor(() =>
            expect(document.querySelector('.lib-autocomplete-panel--open')).toBeTruthy(),
        );
        // One settled frame: the overlay re-positions after first render.
        await new Promise(requestAnimationFrame);
        const box = canvasElement.querySelector('.lib-form-field__box')!.getBoundingClientRect();
        const pane = document
            .querySelector('.lib-autocomplete-panel')!
            .closest('.cdk-overlay-pane')!
            .getBoundingClientRect();
        await expect(Math.abs(pane.left - box.left)).toBeLessThanOrEqual(1);
        await expect(Math.abs(pane.width - box.width)).toBeLessThanOrEqual(1);
    },
};
