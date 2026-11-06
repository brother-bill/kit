import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { of } from 'rxjs';
import { DayNightToggleComponent } from './day-night-toggle.component';

/**
 * `lib-day-night-toggle` is an illustrated light/dark switch. Its state is
 * driven by an `isChecked$` observable (`true` → light), and it emits the new
 * light state via the `checked` output on each toggle.
 *
 * Under the artwork is a native `<input type="checkbox" role="switch">`, named
 * by the visible `label` ("Dark mode" by default, run through the lib's
 * `translate` pipe) and on in the dark theme: "Dark mode, switch, on". Space and
 * Enter toggle it.
 */
const meta: Meta<DayNightToggleComponent> = {
    title: 'Patterns/Day Night Toggle',
    component: DayNightToggleComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [DayNightToggleComponent] })],
    argTypes: {
        isChecked$: { control: false, description: 'Observable<boolean> — true renders the light state' },
        label: { control: 'text', description: 'Visible label and accessible name (a translation key in an i18n app)' },
        checked: { action: 'checked', description: 'Emits the new checked value on toggle' },
    },
    render: (args) => ({
        props: args,
        template: `
            <div style="display: flex; flex-direction: column; align-items: center; gap: 0.75rem;">
                <lib-day-night-toggle [isChecked$]="isChecked$" [label]="label" (checked)="checked($event)" />
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<DayNightToggleComponent>;

export const Light: Story = { args: { isChecked$: of(true), label: 'Dark mode' } };
export const Dark: Story = { args: { isChecked$: of(false), label: 'Dark mode' } };
