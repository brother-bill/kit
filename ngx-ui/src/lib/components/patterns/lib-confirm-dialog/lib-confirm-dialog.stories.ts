import type { Meta, StoryObj } from '@storybook/angular';
import { applicationConfig, moduleMetadata } from '@storybook/angular';
import { LibConfirmDialogComponent } from './lib-confirm-dialog.component';
import type { LibConfirmDialogData } from './lib-confirm-dialog.component';
import { LibDialogRef, LIB_DIALOG_DATA } from '../../../services/responsive-dialog/lib-dialog-ref';

/**
 * Generic confirmation dialog. In production it is opened through
 * `ResponsiveDialogService`, which injects a real `LibDialogRef` and the
 * `LIB_DIALOG_DATA` payload. To render it statically in the catalog we provide a
 * no-op `LibDialogRef` and supply the data directly, so the panel shows exactly
 * as it would inside the CDK overlay.
 *
 * The `isDanger` variant styles the confirm button with the `warn` color for
 * destructive actions.
 */

/** A `LibDialogRef` stub so the component's `inject()` calls resolve in isolation. */
const noopDialogRef = {
    close: () => {
        // noop stub for isolated stories
    },
} as unknown as LibDialogRef<LibConfirmDialogComponent, boolean>;

const DEFAULT_DATA: LibConfirmDialogData = {
    title: 'Discard changes?',
    message: 'You have unsaved edits. If you leave now they will be lost.',
    confirmText: 'Discard',
    cancelText: 'Keep editing',
};

function withData(data: LibConfirmDialogData) {
    return applicationConfig({
        providers: [
            { provide: LibDialogRef, useValue: noopDialogRef },
            { provide: LIB_DIALOG_DATA, useValue: data },
        ],
    });
}

const meta: Meta<LibConfirmDialogComponent> = {
    title: 'Patterns/Confirm Dialog',
    component: LibConfirmDialogComponent,
    tags: ['autodocs'],
    decorators: [
        moduleMetadata({ imports: [LibConfirmDialogComponent] }),
        withData(DEFAULT_DATA),
    ],
    render: () => ({
        template: `
            <div style="max-width: 360px; padding: 1.5rem; border-radius: 12px; background: var(--ui-surface); box-shadow: 0 8px 24px rgba(0, 0, 0, 0.2);">
                <lib-confirm-dialog />
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibConfirmDialogComponent>;

export const Default: Story = {};

export const Danger: Story = {
    decorators: [
        withData({
            title: 'Delete payee',
            message: 'This permanently removes the payee and unlinks it from all transactions.',
            confirmText: 'Delete',
            cancelText: 'Cancel',
            isDanger: true,
        }),
    ],
};
