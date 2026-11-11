import { ApplicationRef, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Dialog } from '@angular/cdk/dialog';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LibConfirmDialogComponent } from '../../components/patterns/lib-confirm-dialog/lib-confirm-dialog.component';
import type { LibConfirmDialogData } from '../../components/patterns/lib-confirm-dialog/lib-confirm-dialog.component';
import { LibBottomSheetService } from '../bottom-sheet/lib-bottom-sheet.service';
import { BreakpointService } from '../breakpoint/breakpoint.service';
import { LibDialogTitleDirective } from './lib-dialog.directives';
import { ResponsiveDialogService } from './responsive-dialog.service';

@Component({
    selector: 'lib-test-titled-dialog',
    imports: [LibDialogTitleDirective],
    template: `
        @if (showTitle()) {
            <h2 libDialogTitle>Move transactions</h2>
        }
        <p>Body</p>
    `,
})
class TitledDialogComponent {
    readonly showTitle = signal(true);
}

@Component({
    selector: 'lib-test-own-id-dialog',
    imports: [LibDialogTitleDirective],
    template: `<h2 libDialogTitle id="my-title">Rename budget</h2>`,
})
class OwnIdDialogComponent {}

@Component({
    selector: 'lib-test-untitled-dialog',
    template: `<h2 id="plain-heading">Plain heading</h2>`,
})
class UntitledDialogComponent {}

@Component({
    selector: 'lib-test-inline-title',
    imports: [LibDialogTitleDirective],
    template: `<h2 libDialogTitle>Not in a dialog</h2>`,
})
class InlineTitleComponent {}

/**
 * LIB-21: a dialog opened through the shared services is named by its
 * `libDialogTitle` heading, so a screen reader announces "<title>, dialog"
 * rather than an unnamed "dialog" (WCAG 4.1.2). Real CDK Dialog, real DOM:
 * the assertion is on the rendered `role="dialog"` container.
 */
describe('LibDialogTitleDirective', () => {
    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [{ provide: BreakpointService, useValue: { isPhone: signal(false) } }],
        });
    });

    afterEach(() => {
        TestBed.inject(Dialog).closeAll();
    });

    /** Lets the title's deferred registration land, then renders it. */
    async function settle(): Promise<void> {
        await Promise.resolve();
        await TestBed.inject(ApplicationRef).whenStable();
        TestBed.inject(ApplicationRef).tick();
    }

    function dialogContainer(): HTMLElement {
        const containers = document.querySelectorAll<HTMLElement>('[role="dialog"]');
        expect(containers).toHaveLength(1);
        return containers[0];
    }

    /** The text the container's `aria-labelledby` resolves to. */
    function accessibleName(container: HTMLElement): string | null {
        const id = container.getAttribute('aria-labelledby');
        return id ? (document.getElementById(id)?.textContent.trim() ?? null) : null;
    }

    it('names a confirm dialog opened through ResponsiveDialogService by its title', async () => {
        TestBed.inject(ResponsiveDialogService).open<LibConfirmDialogComponent, LibConfirmDialogData>(
            LibConfirmDialogComponent,
            { width: '400px', data: { title: 'Delete payee', message: 'This cannot be undone.' } },
        );
        await settle();

        const container = dialogContainer();
        const title = container.querySelector<HTMLElement>('[libDialogTitle]')!;
        expect(title.id).toMatch(/^lib-dialog-title-/);
        expect(container.getAttribute('aria-labelledby')).toBe(title.id);
        expect(accessibleName(container)).toBe('Delete payee');
    });

    it('gives each title its own id', async () => {
        const service = TestBed.inject(ResponsiveDialogService);
        service.open(TitledDialogComponent);
        service.open(TitledDialogComponent);
        await settle();

        const containers = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')];
        const ids = containers.map((c) => c.getAttribute('aria-labelledby'));
        expect(ids).toHaveLength(2);
        expect(ids[0]).toBeTruthy();
        expect(ids[0]).not.toBe(ids[1]);
        containers.forEach((c) => expect(accessibleName(c)).toBe('Move transactions'));
    });

    it("keeps a heading's own id", async () => {
        TestBed.inject(ResponsiveDialogService).open(OwnIdDialogComponent);
        await settle();

        expect(dialogContainer().getAttribute('aria-labelledby')).toBe('my-title');
    });

    it('drops the name when the title leaves the dialog', async () => {
        const ref = TestBed.inject(ResponsiveDialogService).open(TitledDialogComponent);
        await settle();
        expect(accessibleName(dialogContainer())).toBe('Move transactions');

        ref.componentInstance!.showTitle.set(false);
        await settle();
        expect(dialogContainer().hasAttribute('aria-labelledby')).toBe(false);
    });

    it('lets an explicit ariaLabel win over the title', async () => {
        TestBed.inject(ResponsiveDialogService).open(TitledDialogComponent, {
            ariaLabel: 'Bulk move',
        });
        await settle();

        const container = dialogContainer();
        expect(container.getAttribute('aria-label')).toBe('Bulk move');
        expect(container.hasAttribute('aria-labelledby')).toBe(false);
    });

    it('passes ariaLabelledBy through for a heading that is not a libDialogTitle', async () => {
        TestBed.inject(ResponsiveDialogService).open(UntitledDialogComponent, {
            ariaLabelledBy: 'plain-heading',
        });
        await settle();

        expect(accessibleName(dialogContainer())).toBe('Plain heading');
    });

    it('names a bottom sheet by its title', async () => {
        TestBed.inject(LibBottomSheetService).open(TitledDialogComponent);
        await settle();

        expect(accessibleName(dialogContainer())).toBe('Move transactions');
    });

    it('passes ariaLabelledBy through on a bottom sheet', async () => {
        TestBed.inject(LibBottomSheetService).open(UntitledDialogComponent, {
            ariaLabelledBy: 'plain-heading',
        });
        await settle();

        expect(accessibleName(dialogContainer())).toBe('Plain heading');
    });

    it('only sets an id outside a dialog', async () => {
        const fixture = TestBed.createComponent(InlineTitleComponent);
        fixture.detectChanges();
        await settle();

        const title = (fixture.nativeElement as HTMLElement).querySelector('h2')!;
        expect(title.id).toMatch(/^lib-dialog-title-/);
        expect(title.classList).toContain('lib-dialog__title');
    });
});
