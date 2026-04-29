import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { LibBtnDirective } from '../../base/lib-button/lib-btn.directive';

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
    imports: [MatButtonModule, MatDialogModule, LibBtnDirective],
    template: `
        <h2 mat-dialog-title>{{ data.title }}</h2>

        <mat-dialog-content>
            <p class="message">{{ data.message }}</p>
        </mat-dialog-content>

        <mat-dialog-actions align="end">
            <button mat-button libBtn (click)="cancel()">
                {{ data.cancelText ?? 'Cancel' }}
            </button>
            <button
                mat-flat-button
                libBtn
                [color]="data.isDanger ? 'warn' : 'primary'"
                (click)="confirm()">
                {{ data.confirmText ?? 'Confirm' }}
            </button>
        </mat-dialog-actions>
    `,
    styles: [
        `
            .message {
                margin: 0;
                font-size: 0.9375rem;
                line-height: 1.6;
                color: var(--mat-sys-on-surface);
                white-space: pre-wrap;
            }
        `,
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LibConfirmDialogComponent {
    private readonly dialogRef = inject(MatDialogRef<LibConfirmDialogComponent, boolean>);
    readonly data = inject<LibConfirmDialogData>(MAT_DIALOG_DATA);

    confirm(): void {
        this.dialogRef.close(true);
    }

    cancel(): void {
        this.dialogRef.close(false);
    }
}
