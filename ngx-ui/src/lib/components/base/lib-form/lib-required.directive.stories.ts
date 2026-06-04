import { Component } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibRequiredDirective } from './lib-required.directive';
import { LibFormFieldComponent } from '../lib-form-field/lib-form-field.component';
import { LibInputDirective } from '../lib-form-field/lib-input.directive';
import { LibLabelComponent, LibHintComponent } from '../lib-form-field/lib-form-field-parts';

/**
 * `libRequired` detects `Validators.required` on the bound reactive control and
 * reflects it as `aria-required` on the input (and a required marker on Material
 * labels). Applied to a labelled `<input libInput>` whose `lib-form-field` also
 * renders the asterisk. Toggle the validator with the control below.
 */
@Component({
    selector: 'lib-required-demo',
    standalone: true,
    imports: [
        ReactiveFormsModule,
        LibRequiredDirective,
        LibFormFieldComponent,
        LibInputDirective,
        LibLabelComponent,
        LibHintComponent,
    ],
    template: `
        <lib-form-field style="width: 320px;">
            <lib-label>Email</lib-label>
            <input libInput type="email" libRequired [formControl]="control" placeholder="you@example.com" />
            <lib-hint>aria-required is driven by the control's validator</lib-hint>
        </lib-form-field>
    `,
})
class RequiredDemoComponent {
    readonly control = new FormControl('', [Validators.required, Validators.email]);
}

const meta: Meta<RequiredDemoComponent> = {
    title: 'Base/Form/Required',
    component: RequiredDemoComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [RequiredDemoComponent] })],
    render: () => ({ template: `<lib-required-demo />` }),
};

export default meta;
type Story = StoryObj<RequiredDemoComponent>;

export const Default: Story = {};
