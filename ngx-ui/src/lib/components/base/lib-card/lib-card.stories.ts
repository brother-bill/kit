import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import {
    LibCardComponent,
    LibCardActionsComponent,
    LibCardContentComponent,
    LibCardHeaderComponent,
    LibCardSubtitleComponent,
    LibCardTitleComponent,
} from './lib-card.component';

const meta: Meta<LibCardComponent> = {
    title: 'Base/Card',
    component: LibCardComponent,
    tags: ['autodocs'],
    decorators: [
        moduleMetadata({
            imports: [
                LibCardHeaderComponent,
                LibCardTitleComponent,
                LibCardSubtitleComponent,
                LibCardContentComponent,
                LibCardActionsComponent,
            ],
        }),
    ],
    argTypes: {
        appearance: {
            control: 'inline-radio',
            options: ['outlined', 'raised', 'filled'],
            description: 'Card appearance style',
        },
        frosted: { control: 'boolean', description: 'Frosted-glass backdrop blur' },
    },
    args: { appearance: 'outlined', frosted: false },
    render: (args) => ({
        props: args,
        template: `
            <lib-card [appearance]="appearance" [frosted]="frosted" style="max-width: 320px;">
                <lib-card-header>
                    <lib-card-title>Card title</lib-card-title>
                    <lib-card-subtitle>Supporting subtitle</lib-card-subtitle>
                </lib-card-header>
                <lib-card-content>
                    A themed ngx-ui card rendered in a real browser by Storybook.
                </lib-card-content>
            </lib-card>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibCardComponent>;

export const Outlined: Story = {};
export const Raised: Story = { args: { appearance: 'raised' } };
export const Filled: Story = { args: { appearance: 'filled' } };
