import { InteractivityChecker } from '@angular/cdk/a11y';
import { Dialog } from '@angular/cdk/dialog';
import { ApplicationRef, Injectable, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BreakpointService } from '../../../services/breakpoint/breakpoint.service';
import { LIB_DIALOG_DATA, LibDialogRef } from '../../../services/responsive-dialog/lib-dialog-ref';
import { ResponsiveDialogService } from '../../../services/responsive-dialog/responsive-dialog.service';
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

/**
 * jsdom lays nothing out, so CDK's checker reports every element invisible and
 * the dialog's focus trap finds nothing to focus. Everything here is rendered,
 * so say so; tabbability (tabindex, disabled, DOM order) is still the CDK's.
 */
@Injectable()
class RenderedInteractivityChecker extends InteractivityChecker {
    override isVisible(): boolean {
        return true;
    }
}

/**
 * LIB-20: the confirm dialog as the apps open it, through
 * `ResponsiveDialogService` on real CDK Dialog. Focus moves in on open,
 * Escape answers "no answer" (`undefined`, which callers treat as cancel),
 * and focus goes back to the button that asked, whichever way it closes.
 */
describe('LibConfirmDialogComponent opened through ResponsiveDialogService', () => {
    let opener: HTMLButtonElement;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                provideZonelessChangeDetection(),
                { provide: InteractivityChecker, useClass: RenderedInteractivityChecker },
                { provide: BreakpointService, useValue: { isPhone: signal(false) } },
            ],
        });
        opener = document.createElement('button');
        opener.textContent = 'Delete payee';
        document.body.append(opener);
        opener.focus();
    });

    afterEach(() => {
        TestBed.inject(Dialog).closeAll();
        opener.remove();
        TestBed.resetTestingModule();
    });

    /** Renders the dialog and lets CDK's after-render initial focus land. */
    async function settle(): Promise<void> {
        const app = TestBed.inject(ApplicationRef);
        app.tick();
        await app.whenStable();
        await new Promise((resolve) => setTimeout(resolve));
    }

    async function open() {
        const ref = TestBed.inject(ResponsiveDialogService).open<
            LibConfirmDialogComponent,
            LibConfirmDialogData,
            boolean
        >(LibConfirmDialogComponent, {
            width: '400px',
            data: { title: 'Delete payee', message: 'This cannot be undone.', confirmText: 'Delete', isDanger: true },
        });
        const closed = vi.fn();
        ref.afterClosed().subscribe(closed);
        await settle();
        const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
        const [cancel, confirm] = Array.from(dialog.querySelectorAll<HTMLButtonElement>('lib-dialog-actions button'));
        return { closed, dialog, cancel, confirm };
    }

    const dialogs = () => document.querySelectorAll('[role="dialog"]');

    it('moves focus into the dialog, to its first button, when it opens', async () => {
        const { dialog, cancel } = await open();

        expect(dialog.contains(document.activeElement)).toBe(true);
        expect(document.activeElement).toBe(cancel);
    });

    it('closes on Escape with no answer, and gives focus back to its opener', async () => {
        const { closed } = await open();

        document.activeElement!.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true, cancelable: true }),
        );
        await settle();

        expect(closed).toHaveBeenCalledExactlyOnceWith(undefined);
        expect(dialogs()).toHaveLength(0);
        expect(document.activeElement).toBe(opener);
    });

    it('gives focus back to its opener after an answer', async () => {
        const { closed, confirm } = await open();

        confirm.focus();
        confirm.click();
        await settle();

        expect(closed).toHaveBeenCalledExactlyOnceWith(true);
        expect(dialogs()).toHaveLength(0);
        expect(document.activeElement).toBe(opener);
    });
});
