import { Component } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibInputClearDirective } from './lib-input-clear.directive';
import { LibFormFieldComponent } from '../lib-form-field/lib-form-field.component';
import { LibInputDirective } from '../lib-form-field/lib-input.directive';
import { LibLabelComponent, LibSuffixDirective } from '../lib-form-field/lib-form-field-parts';
import { LibIconComponent } from '../lib-icon/lib-icon.component';

/**
 * `libInputClear` turns a `<button>` into a clear-the-field affordance bound to a
 * reactive control. The button needs its own accessible name — the directive does
 * NOT add one — so an `.sr-only` text alternative is provided here (the library's
 * visually-hidden utility from `a11y-utilities()`; `cdk-visually-hidden` is a
 * class name only, CDK ships no CSS for it). The input itself is labelled by the
 * `lib-form-field` `<lib-label>`.
 */
@Component({
    selector: 'lib-input-clear-demo',
    standalone: true,
    imports: [
        ReactiveFormsModule,
        LibInputClearDirective,
        LibFormFieldComponent,
        LibInputDirective,
        LibLabelComponent,
        LibSuffixDirective,
        LibIconComponent,
    ],
    template: `
        <lib-form-field style="width: 320px;">
            <lib-label>Search</lib-label>
            <input libInput [formControl]="control" placeholder="Type then clear…" />
            <button libSuffix type="button" [libInputClear]="control">
                <lib-icon name="close" />
                <span class="sr-only">Clear search</span>
            </button>
        </lib-form-field>
    `,
})
class InputClearDemoComponent {
    readonly control = new FormControl('Groceries');
}

const meta: Meta<InputClearDemoComponent> = {
    title: 'Base/Form/Input Clear',
    component: InputClearDemoComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [InputClearDemoComponent] })],
    render: () => ({ template: `<lib-input-clear-demo />` }),
};

export default meta;
type Story = StoryObj<InputClearDemoComponent>;

export const Default: Story = {};
