import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibBtnDirective } from '../../components/base/lib-button/lib-btn.directive';
import {
    LibDialogActionsComponent,
    LibDialogContentComponent,
    LibDialogTitleDirective,
} from '../responsive-dialog/lib-dialog.directives';
import { LIB_BOTTOM_SHEET_DATA, LibBottomSheetRef, LibBottomSheetService } from './lib-bottom-sheet.service';

interface PlaceSheetData {
    name: string;
    address: string;
}

/** A sheet's content as the apps write one: a titled heading, a body, actions. */
@Component({
    selector: 'lib-story-place-sheet',
    imports: [LibBtnDirective, LibDialogTitleDirective, LibDialogContentComponent, LibDialogActionsComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <h2 libDialogTitle>{{ data.name }}</h2>
        <lib-dialog-content>
            <p style="margin: 0; color: var(--ui-on-surface)">{{ data.address }}</p>
        </lib-dialog-content>
        <lib-dialog-actions align="end">
            <button type="button" appearance="text" libBtn (click)="ref.dismiss()">Close</button>
            <button type="button" appearance="filled" libBtn (click)="ref.dismiss('directions')">
                Directions
            </button>
        </lib-dialog-actions>
    `,
})
class PlaceSheetComponent {
    readonly data = inject<PlaceSheetData>(LIB_BOTTOM_SHEET_DATA);
    readonly ref = inject<LibBottomSheetRef<PlaceSheetComponent, string>>(LibBottomSheetRef);
}

/** Opens the sheet the way the apps do: through the service, from a button. */
@Component({
    selector: 'lib-story-bottom-sheet-opener',
    imports: [LibBtnDirective],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `<button type="button" appearance="filled" libBtn class="open-sheet" (click)="open()">Show place</button>`,
})
class BottomSheetOpenerComponent {
    private readonly sheets = inject(LibBottomSheetService);

    open(): void {
        this.sheets.open<PlaceSheetComponent, PlaceSheetData, string>(PlaceSheetComponent, {
            data: { name: 'Lighthouse café', address: '12 Harbour Road, open until 18:00' },
        });
    }
}

/**
 * `LibBottomSheetService.open(component, config?)`: CDK Dialog anchored to
 * the bottom of the viewport, full width, rounded top. The opened component
 * injects `LibBottomSheetRef` and `LIB_BOTTOM_SHEET_DATA`. Focus moves into
 * the sheet on open and back to the opener on close; Escape and the backdrop
 * dismiss it unless `disableClose`. Name it with a `libDialogTitle` heading.
 *
 * VRT is off: the sheet is an overlay opened on click, and the crop is
 * `#storybook-root` under a backdrop.
 */
const meta: Meta<BottomSheetOpenerComponent> = {
    title: 'Services/Bottom Sheet',
    tags: ['autodocs'],
    parameters: { vrt: { disable: true } },
    decorators: [moduleMetadata({ imports: [BottomSheetOpenerComponent] })],
    render: () => ({ template: `<lib-story-bottom-sheet-opener />` }),
};
export default meta;

type Story = StoryObj<BottomSheetOpenerComponent>;

export const Default: Story = {};

/**
 * The sheet open, so the axe gate, the hover-contrast sweep and the theme
 * matrix check it as rendered in the overlay (audit LIB-20). The play function
 * asserts what axe cannot: the sheet is named by its title and focus is inside.
 */
export const Open: Story = {
    play: async () => {
        const { expect, userEvent, waitFor } = await import('storybook/test');

        await userEvent.click(document.querySelector<HTMLButtonElement>('.open-sheet')!);

        await waitFor(
            () => expect(document.querySelector('[role="dialog"]')?.getAttribute('aria-labelledby')).toBeTruthy(),
            { timeout: 3000 },
        );
        const sheet = document.querySelector<HTMLElement>('[role="dialog"]')!;
        await expect(sheet.closest('.lib-bottom-sheet-panel')).not.toBeNull();
        const title = document.getElementById(sheet.getAttribute('aria-labelledby')!);
        await expect(title?.textContent.trim()).toBe('Lighthouse café');
        await waitFor(() => expect(sheet.contains(document.activeElement)).toBe(true), { timeout: 3000 });
    },
};
