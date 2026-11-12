import { InteractivityChecker } from '@angular/cdk/a11y';
import { Dialog } from '@angular/cdk/dialog';
import { OverlayContainer } from '@angular/cdk/overlay';
import { ApplicationRef, ChangeDetectionStrategy, Component, Injectable, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    LIB_BOTTOM_SHEET_DATA,
    LibBottomSheetRef,
    LibBottomSheetService,
    type LibBottomSheetConfig,
} from './lib-bottom-sheet.service';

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

interface SheetData {
    place: string;
}

@Component({
    selector: 'lib-test-sheet',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <h2>{{ data.place }}</h2>
        <button type="button" class="directions">Directions</button>
        <button type="button" class="done" (click)="ref.dismiss('done')">Done</button>
    `,
})
class TestSheetComponent {
    readonly data = inject<SheetData>(LIB_BOTTOM_SHEET_DATA);
    readonly ref = inject<LibBottomSheetRef<TestSheetComponent, string>>(LibBottomSheetRef);
}

/**
 * LIB-20: the bottom sheet is one of the a11y-critical overlays. Real CDK
 * Dialog, real DOM: focus moves into the sheet when it opens, Escape and the
 * backdrop dismiss it unless `disableClose`, and focus goes back to whatever
 * opened it, so a keyboard user is not dropped at the top of the page.
 */
describe('LibBottomSheetService', () => {
    let service: LibBottomSheetService;
    let container: HTMLElement;
    let opener: HTMLButtonElement;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [{ provide: InteractivityChecker, useClass: RenderedInteractivityChecker }],
        });
        service = TestBed.inject(LibBottomSheetService);
        container = TestBed.inject(OverlayContainer).getContainerElement();
        opener = document.createElement('button');
        opener.textContent = 'Show place';
        document.body.append(opener);
        opener.focus();
    });

    afterEach(() => {
        TestBed.inject(Dialog).closeAll();
        opener.remove();
        TestBed.resetTestingModule();
    });

    /** Renders the sheet and lets CDK's after-render initial focus land. */
    async function settle(): Promise<void> {
        const app = TestBed.inject(ApplicationRef);
        app.tick();
        await app.whenStable();
        await new Promise((resolve) => setTimeout(resolve));
    }

    function open(config: LibBottomSheetConfig<SheetData> = {}) {
        return service.open<TestSheetComponent, SheetData, string>(TestSheetComponent, {
            data: { place: 'Lighthouse café' },
            ...config,
        });
    }

    const sheet = () => container.querySelector<HTMLElement>('[role="dialog"]');
    const escape = () =>
        document.activeElement!.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true, cancelable: true }),
        );
    const backdrop = () => container.querySelector<HTMLElement>('.cdk-overlay-backdrop')!;

    it('anchors a full-width pane to the bottom, keeping the caller\'s panel classes', async () => {
        open({ panelClass: ['place-sheet', 'tall'] });
        await settle();

        const pane = container.querySelector<HTMLElement>('.cdk-overlay-pane')!;
        expect([...pane.classList]).toEqual(expect.arrayContaining(['lib-bottom-sheet-panel', 'place-sheet', 'tall']));
        expect(pane.style.width).toBe('100vw');
        expect(pane.style.maxWidth).toBe('100vw');
        expect(pane.parentElement!.style.alignItems).toBe('flex-end');
    });

    it('injects the data and the same ref it returns into the sheet', async () => {
        const ref = open();
        await settle();

        expect(sheet()!.querySelector('h2')!.textContent).toBe('Lighthouse café');
        const dismissed = vi.fn();
        ref.afterDismissed().subscribe(dismissed);
        sheet()!.querySelector<HTMLButtonElement>('.done')!.click();

        expect(dismissed).toHaveBeenCalledExactlyOnceWith('done');
        expect(sheet()).toBeNull();
    });

    it('moves focus into the sheet when it opens', async () => {
        open();
        await settle();

        expect(sheet()!.contains(document.activeElement)).toBe(true);
        expect(document.activeElement).toBe(sheet()!.querySelector('.directions'));
    });

    it('closes on Escape with no result, and gives focus back to its opener', async () => {
        const ref = open();
        const dismissed = vi.fn();
        ref.afterDismissed().subscribe(dismissed);
        await settle();

        escape();
        await settle();

        expect(dismissed).toHaveBeenCalledExactlyOnceWith(undefined);
        expect(sheet()).toBeNull();
        expect(document.activeElement).toBe(opener);
    });

    it('closes on a backdrop click', async () => {
        const ref = open();
        const dismissed = vi.fn();
        ref.afterDismissed().subscribe(dismissed);
        await settle();

        backdrop().click();

        expect(dismissed).toHaveBeenCalledExactlyOnceWith(undefined);
        expect(sheet()).toBeNull();
    });

    it('stays open on Escape and a backdrop click with disableClose, reporting the click', async () => {
        const ref = open({ disableClose: true });
        const dismissed = vi.fn();
        const clicked = vi.fn();
        ref.afterDismissed().subscribe(dismissed);
        ref.backdropClick().subscribe(clicked);
        await settle();

        escape();
        backdrop().click();
        await settle();

        expect(dismissed).not.toHaveBeenCalled();
        expect(clicked).toHaveBeenCalledOnce();
        expect(sheet()!.contains(document.activeElement)).toBe(true);

        ref.dismiss();
        await settle();
        expect(document.activeElement).toBe(opener);
    });
});
