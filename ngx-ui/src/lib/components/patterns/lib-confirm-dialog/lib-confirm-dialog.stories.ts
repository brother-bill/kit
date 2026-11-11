import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import type { Meta, StoryObj } from '@storybook/angular';
import { applicationConfig, moduleMetadata } from '@storybook/angular';
import { LibConfirmDialogComponent } from './lib-confirm-dialog.component';
import type { LibConfirmDialogData } from './lib-confirm-dialog.component';
import { LibDialogRef, LIB_DIALOG_DATA } from '../../../services/responsive-dialog/lib-dialog-ref';
import { ResponsiveDialogService } from '../../../services/responsive-dialog/responsive-dialog.service';
import { LibBtnDirective } from '../../base/lib-button/lib-btn.directive';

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

/** Opens the confirm dialog the way the apps do: through the service. */
@Component({
    selector: 'lib-story-confirm-dialog-opener',
    imports: [LibBtnDirective],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `<button type="button" appearance="filled" libBtn="warn" class="open-confirm" (click)="open()">Delete payee</button>`,
})
class ConfirmDialogOpener {
    private readonly dialogs = inject(ResponsiveDialogService);

    open(): void {
        this.dialogs.open<LibConfirmDialogComponent, LibConfirmDialogData, boolean>(LibConfirmDialogComponent, {
            width: '400px',
            data: {
                title: 'Delete payee',
                message: 'This permanently removes the payee and unlinks it from all transactions.',
                confirmText: 'Delete',
                isDanger: true,
            },
        });
    }
}

/**
 * The dialog as production opens it: `ResponsiveDialogService` on CDK
 * Dialog, in the overlay. The static stories above render the panel alone and
 * so cannot show what a screen reader hears: the `role="dialog"` container
 * takes its accessible name from the `libDialogTitle` heading through
 * `aria-labelledby` (audit LIB-21; axe's `aria-dialog-name` rule is
 * best-practice, outside the WCAG tags the gate runs, so this play function is
 * the check). The dialog is left open so the axe, hover-contrast and
 * text-spacing passes check it as rendered in the overlay.
 *
 * No VRT baseline: the crop is `#storybook-root` with a backdrop over it, and
 * the panel's pixels are already held by Default and Danger.
 */
export const OpenedThroughService: Story = {
    parameters: { vrt: { disable: true } },
    render: () => ({
        template: `<lib-story-confirm-dialog-opener />`,
        moduleMetadata: { imports: [ConfirmDialogOpener] },
    }),
    play: async () => {
        const { expect, userEvent, waitFor } = await import('storybook/test');

        await userEvent.click(document.querySelector<HTMLButtonElement>('.open-confirm')!);

        await waitFor(
            () => expect(document.querySelector('[role="dialog"]')?.getAttribute('aria-labelledby')).toBeTruthy(),
            { timeout: 3000 },
        );
        const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
        const title = document.getElementById(dialog.getAttribute('aria-labelledby')!);
        await expect(title?.textContent.trim()).toBe('Delete payee');
        await expect(dialog.contains(title)).toBe(true);
        await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true), { timeout: 3000 });
    },
};
