import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibBtnDirective } from '../../components/base/lib-button/lib-btn.directive';
import { LibSnackbarService } from './lib-snackbar.service';

/** Buttons that open snackbars, so one-at-a-time and the held countdown can be tried. */
@Component({
    selector: 'lib-snackbar-story-demo',
    standalone: true,
    imports: [LibBtnDirective],
    template: `
        <div style="display: flex; gap: 0.5rem; flex-wrap: wrap">
            <button libBtn appearance="filled" type="button" (click)="undo()">Remove an item (Undo, 5 s)</button>
            <button libBtn appearance="outlined" type="button" (click)="saved()">Save (2.5 s)</button>
            <button libBtn appearance="outlined" type="button" (click)="sticky()">Offer a reload (stays)</button>
        </div>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
})
class SnackbarDemoComponent {
    private readonly snackbar = inject(LibSnackbarService);
    private count = 0;

    undo(): void {
        this.count++;
        this.snackbar.open(`Removed item ${this.count}`, 'Undo', { duration: 5000 });
    }
    saved(): void {
        this.snackbar.open('Saved', undefined, { duration: 2500 });
    }
    sticky(): void {
        this.snackbar.open('A new version is ready', 'Reload');
    }
}

/**
 * `LibSnackbarService.open(message, action?, config?)`. One snackbar shows at
 * a time: opening another replaces it. A `duration` countdown is held while
 * the pointer is over the snackbar or focus is inside it, and restarts in full
 * when both leave, so an Undo stays reachable (WCAG 2.2.1). The message is
 * announced politely through CDK `LiveAnnouncer`.
 *
 * VRT is off: the snackbar is a fixed-position overlay opened on click, so a
 * capture would be of the buttons only.
 */
const meta: Meta<SnackbarDemoComponent> = {
    title: 'Services/Snackbar',
    tags: ['autodocs'],
    parameters: { vrt: { disable: true } },
    decorators: [moduleMetadata({ imports: [SnackbarDemoComponent] })],
    render: () => ({ template: `<lib-snackbar-story-demo />` }),
};
export default meta;

type Story = StoryObj<SnackbarDemoComponent>;

export const Default: Story = {};
