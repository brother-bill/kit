import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { describe, expect, it, vi } from 'vitest';
import { LIB_DIALOG_DATA, LibDialogRef } from '../../../services/responsive-dialog/lib-dialog-ref';
import { LibConfirmDialogComponent, type LibConfirmDialogData } from './lib-confirm-dialog.component';

function setup(data: LibConfirmDialogData, translations?: Record<string, unknown>) {
    const close = vi.fn();
    TestBed.configureTestingModule({
        imports: [LibConfirmDialogComponent, ...(translations ? [TranslateModule.forRoot()] : [])],
        providers: [
            provideZonelessChangeDetection(),
            { provide: LibDialogRef, useValue: { close } },
            { provide: LIB_DIALOG_DATA, useValue: data },
        ],
    });
    if (translations) {
        const translate = TestBed.inject(TranslateService);
        translate.setTranslation('es', translations);
        translate.use('es');
    }
    const fixture = TestBed.createComponent(LibConfirmDialogComponent);
    fixture.detectChanges();
    const buttons = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('lib-dialog-actions button'),
    );
    return { close, cancel: buttons[0], confirm: buttons[1] };
}

describe('LibConfirmDialogComponent', () => {
    it('labels its buttons from the lib strings by default (audit LIB-29)', () => {
        const { cancel, confirm } = setup({ title: 'Delete payee', message: 'Sure?' });
        expect(cancel.textContent!.trim()).toBe('Cancel');
        expect(confirm.textContent!.trim()).toBe('Confirm');
    });

    it('labels them in the app language when it translates the keys', () => {
        const { cancel, confirm } = setup(
            { title: 'Eliminar', message: '¿Seguro?' },
            { a11y: { cancel: 'Cancelar', confirm: 'Confirmar' } },
        );
        expect(cancel.textContent!.trim()).toBe('Cancelar');
        expect(confirm.textContent!.trim()).toBe('Confirmar');
    });

    it('prefers the caller\'s own text', () => {
        const { cancel, confirm } = setup({
            title: 'Delete payee',
            message: 'Sure?',
            cancelText: 'Keep it',
            confirmText: 'Delete',
        });
        expect(cancel.textContent!.trim()).toBe('Keep it');
        expect(confirm.textContent!.trim()).toBe('Delete');
    });

    it('closes with the answer', () => {
        const { close, cancel, confirm } = setup({ title: 'T', message: 'M' });
        confirm.click();
        cancel.click();
        expect(close.mock.calls).toEqual([[true], [false]]);
    });
});
