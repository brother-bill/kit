import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibObjectCellComponent } from './lib-object-cell.component';

/**
 * Inline-editable object cell for complex values (categories, accounts). Without
 * a custom editor template it shows an optional icon + `displayText`; the editor
 * panel body is projected via an `#editorTemplate`. This story uses the simple
 * display-text form to keep the harness minimal.
 */
const meta: Meta<LibObjectCellComponent> = {
    title: 'Base/Editable Cell/Object Cell',
    component: LibObjectCellComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [LibObjectCellComponent] })],
    argTypes: {
        displayText: { control: 'text' },
        icon: { control: 'text' },
        label: { control: 'text' },
        placeholder: { control: 'text' },
        disabled: { control: 'boolean' },
    },
    args: {
        displayText: 'Groceries',
        icon: 'category',
        label: 'Category',
        placeholder: 'Uncategorized',
        disabled: false,
    },
    render: (args) => ({
        props: args,
        template: `
            <div style="position: relative; width: 220px; height: 44px; border: 1px solid var(--ui-outline, #ccc); border-radius: 4px;">
                <lib-object-cell
                    [displayText]="displayText"
                    [icon]="icon"
                    [label]="label"
                    [placeholder]="placeholder"
                    [disabled]="disabled" />
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibObjectCellComponent>;

export const Default: Story = {};
export const Empty: Story = { args: { displayText: '' } };
export const Disabled: Story = { args: { disabled: true } };
