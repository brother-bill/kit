import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { of } from 'rxjs';
import { DayNightToggleComponent } from './day-night-toggle.component';

/**
 * `lib-day-night-toggle` is a decorative light/dark control. Its checked state is
 * driven by an `isChecked$` observable (`true` → light), and it emits the new
 * checked value via the `checked` output on each toggle.
 *
 * The control surfaces a visible "Theme: Light/Dark" indicator so it has an
 * accessible textual state alongside the animated sun/moon switch.
 */
const meta: Meta<DayNightToggleComponent> = {
    title: 'Patterns/Day Night Toggle',
    component: DayNightToggleComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [DayNightToggleComponent] })],
    argTypes: {
        isChecked$: { control: false, description: 'Observable<boolean> — true renders the light state' },
        checked: { action: 'checked', description: 'Emits the new checked value on toggle' },
    },
    render: (args) => ({
        props: args,
        template: `
            <div style="display: flex; flex-direction: column; align-items: center; gap: 0.75rem;">
                <h3 id="dn-heading" style="margin: 0; font-size: 0.9375rem;">Appearance</h3>
                <lib-day-night-toggle [isChecked$]="isChecked$" (checked)="checked($event)" />
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<DayNightToggleComponent>;

export const Light: Story = { args: { isChecked$: of(true) } };
export const Dark: Story = { args: { isChecked$: of(false) } };
