import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LibDialogRef, LIB_DIALOG_DATA } from '../../../services/responsive-dialog/lib-dialog-ref';
import {
    LibDialogTitleDirective,
    LibDialogContentComponent,
    LibDialogActionsComponent,
} from '../../../services/responsive-dialog/lib-dialog.directives';
import { LibBtnDirective } from '../../base/lib-button/lib-btn.directive';
import { LibTranslatePipe } from '../../../providers/lib-translate.pipe';

export interface LibConfirmDialogData {
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    /** When true, styles the confirm button with `color="warn"`. */
    isDanger?: boolean;
}

/**
 * Generic confirmation dialog. Open via `ResponsiveDialogService` so it goes
 * full-screen on phones automatically:
 *
 * ```ts
 * const ref = this.responsiveDialog.open<LibConfirmDialogComponent, LibConfirmDialogData, boolean>(
 *   LibConfirmDialogComponent,
 *   { data: { title: 'Delete payee', message: '...', isDanger: true } },
 * );
 * ref.afterClosed().subscribe(confirmed => { ... });
 * ```
 *
 * For deletes that need cascade-handling (replacement selectors, affected-count
 * lookups), build a domain-specific dialog instead — this one is intentionally
 * minimal.
 */
@Component({
    selector: 'lib-confirm-dialog',
    standalone: true,
    imports: [
        LibBtnDirective,
        LibDialogTitleDirective,
        LibDialogContentComponent,
        LibDialogActionsComponent,
        LibTranslatePipe,
    ],
    template: `
        <h2 libDialogTitle>{{ data.title }}</h2>

        <lib-dialog-content>
            <p class="message">{{ data.message }}</p>
        </lib-dialog-content>

        <lib-dialog-actions align="end">
            <button appearance="text" libBtn (click)="cancel()">
                {{ data.cancelText ?? ('a11y.cancel' | translate) }}
            </button>
            <button
                appearance="filled"
                [libBtn]="data.isDanger ? 'warn' : 'primary'"
                (click)="confirm()">
                {{ data.confirmText ?? ('a11y.confirm' | translate) }}
            </button>
        </lib-dialog-actions>
    `,
    styles: [
        `
            .message {
                margin: 0;
                font-size: 0.9375rem;
                line-height: 1.6;
                color: var(--ui-on-surface);
                white-space: pre-wrap;
            }
        `,
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LibConfirmDialogComponent {
    private readonly dialogRef = inject(LibDialogRef<LibConfirmDialogComponent, boolean>);
    readonly data = inject<LibConfirmDialogData>(LIB_DIALOG_DATA);

    confirm(): void {
        this.dialogRef.close(true);
    }

    cancel(): void {
        this.dialogRef.close(false);
    }
}
