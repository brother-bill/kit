import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import {
    LibAutocompleteComponent,
    LibAutocompleteOptionComponent,
    LibAutocompleteTriggerDirective,
} from './lib-autocomplete.component';
import { LibFormFieldComponent } from '../lib-form-field/lib-form-field.component';
import { LibInputDirective } from '../lib-form-field/lib-input.directive';
import { LibLabelComponent, LibHintComponent } from '../lib-form-field/lib-form-field-parts';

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
