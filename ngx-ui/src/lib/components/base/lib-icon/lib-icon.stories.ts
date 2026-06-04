import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibIconComponent } from './lib-icon.component';

/**
 * `lib-icon` renders a classic Material icon from an inline SVG sprite (replaces
 * `mat-icon`). Icons are decorative by default (`aria-hidden`); supply `ariaLabel`
 * to expose the icon as a labelled `img` to assistive tech.
 */
const meta: Meta<LibIconComponent> = {
    title: 'Base/Icon',
    component: LibIconComponent,
    decorators: [moduleMetadata({ imports: [LibIconComponent] })],
    tags: ['autodocs'],
    argTypes: {
        name: {
            control: 'select',
            options: ['delete', 'edit', 'check_circle', 'error', 'info', 'add', 'download', 'close'],
            description: 'Icon name (baked-in sprite name)',
        },
        ariaLabel: {
            control: 'text',
            description: 'Accessible label — when set, the icon is exposed as a labelled image',
        },
    },
    args: { name: 'delete', ariaLabel: '' },
    render: (args) => ({
        props: args,
        template: `<lib-icon [name]="name" [ariaLabel]="ariaLabel" />`,
    }),
};

export default meta;
type Story = StoryObj<LibIconComponent>;

/** Decorative icon (aria-hidden) — meaningful only alongside visible text. */
export const Decorative: Story = {};

/** Standalone meaningful icon exposed to screen readers via `ariaLabel`. */
export const Labelled: Story = { args: { name: 'error', ariaLabel: 'Error' } };
