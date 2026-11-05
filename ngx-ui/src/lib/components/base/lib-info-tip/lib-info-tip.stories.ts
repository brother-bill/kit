import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibInfoTipComponent } from './lib-info-tip.component';

/**
 * `lib-info-tip`: an "i" button that holds the long explanation of the thing
 * beside it. Focus or hover shows it, a click or tap pins it, Escape closes
 * it. The explanation is always the button's accessible description.
 */
const meta: Meta<LibInfoTipComponent> = {
    title: 'Base/Info Tip',
    decorators: [moduleMetadata({ imports: [LibInfoTipComponent] })],
    tags: ['autodocs'],
    argTypes: {
        label: { control: 'text', description: 'Accessible name of the button' },
        position: { control: 'inline-radio', options: ['above', 'below'] },
    },
    args: { label: 'About the Cabin', position: 'above' },
    render: args => ({
        props: args,
        template: `
            <div style="padding: 6rem 2rem; display: flex; align-items: center; gap: 0.5rem;">
                <span>Cabin</span>
                <lib-info-tip [label]="label" [position]="position">
                    <p>A 6 by 5 room, including the back wall.</p>
                    <p>Persian asks which ground you want once you buy it.</p>
                </lib-info-tip>
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibInfoTipComponent>;

export const Above: Story = {};
export const Below: Story = { args: { position: 'below' } };
