import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import type { TemplateRef } from '@angular/core';
import { Component, inject, viewChild } from '@angular/core';
import { Dialog, DialogModule } from '@angular/cdk/dialog';
import { LibSelectComponent } from './lib-select.component';
import { LibOptionComponent } from './lib-option.component';
import { LibOptgroupComponent } from './lib-optgroup.component';
import { LibFormFieldComponent } from '../lib-form-field/lib-form-field.component';
import {
    LibLabelComponent,
    LibHintComponent,
    LibPrefixDirective,
} from '../lib-form-field/lib-form-field-parts';
import { LibIconComponent } from '../lib-icon/lib-icon.component';

/**
 * `lib-select` is a combobox/listbox dropdown with content-projected `lib-option`s
 * (optionally grouped by `lib-optgroup`). It composes with `lib-form-field` via the
 * `LIB_FORM_FIELD_CONTROL` token, so the projected `<lib-label>` supplies the
 * accessible name. Non-form usage drives selection with `[value]` / `(valueChange)`.
 */
const meta: Meta<LibSelectComponent> = {
    title: 'Base/Select',
    component: LibSelectComponent,
    tags: ['autodocs'],
    decorators: [
        moduleMetadata({
            imports: [
                LibOptionComponent,
                LibOptgroupComponent,
                LibFormFieldComponent,
                LibLabelComponent,
                LibHintComponent,
            ],
        }),
    ],
    argTypes: {
        placeholder: { control: 'text', description: 'Shown when nothing is selected' },
        disabledInput: { control: 'boolean', name: 'disabled', description: 'Disabled state' },
        requiredInput: { control: 'boolean', name: 'required', description: 'Required state' },
    },
    args: { placeholder: 'Choose an account', disabledInput: false, requiredInput: false },
    render: (args) => ({
        // Map args to template-only prop names. Assigning args whose keys match
        // the component's signal-input property names (placeholder/disabledInput/
        // requiredInput) clobbers those input functions on the instance, so
        // `this.requiredInput()` throws and aborts change detection on interaction.
        props: { ph: args.placeholder, dis: args.disabledInput, req: args.requiredInput },
        template: `
            <lib-form-field style="width: 320px;">
                <lib-label>Account</lib-label>
                <lib-select [placeholder]="ph" [disabled]="dis" [required]="req">
                    <lib-option value="checking">Checking</lib-option>
                    <lib-option value="savings">Savings</lib-option>
                    <lib-option value="credit">Credit card</lib-option>
                </lib-select>
                <lib-hint>Pick the source account</lib-hint>
            </lib-form-field>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibSelectComponent>;

export const Default: Story = {};

export const Grouped: Story = {
    render: (args) => ({
        props: args,
        template: `
            <lib-form-field style="width: 320px;">
                <lib-label>Account</lib-label>
                <lib-select [placeholder]="placeholder">
                    <lib-optgroup label="Cash">
                        <lib-option value="checking">Checking</lib-option>
                        <lib-option value="savings">Savings</lib-option>
                    </lib-optgroup>
                    <lib-optgroup label="Debt">
                        <lib-option value="credit">Credit card</lib-option>
                        <lib-option value="loan" [disabled]="true">Auto loan (closed)</lib-option>
                    </lib-optgroup>
                </lib-select>
            </lib-form-field>
        `,
    }),
};

export const Disabled: Story = { args: { disabledInput: true } };

/**
 * Owner report: panels opened from a form field sat right of its outlined
 * border (box padding + prefix + gap) and ended short of it. With a prefix
 * icon in the field — the worst case — the open panel's pane must share the
 * box's left edge and width (±1px). The pane is portaled outside
 * `#storybook-root`, so a VRT crop would not show it: the geometry is the
 * assertion, and `playGate` makes it a real gate.
 */
export const FlushWithPrefixedField: Story = {
    parameters: { playGate: true, vrt: { disable: true } },
    render: () => ({
        moduleMetadata: { imports: [LibIconComponent, LibPrefixDirective] },
        template: `
            <lib-form-field style="width: 360px;">
                <lib-icon libPrefix name="attach_money" />
                <lib-label>Account</lib-label>
                <lib-select placeholder="Choose an account">
                    <lib-option value="checking">Checking</lib-option>
                    <lib-option value="savings">Savings</lib-option>
                </lib-select>
            </lib-form-field>
        `,
    }),
    play: async ({ canvasElement }) => {
        const { expect, userEvent, waitFor } = await import('storybook/test');
        await userEvent.click(canvasElement.querySelector<HTMLInputElement>('.lib-select__trigger')!);
        await waitFor(() => expect(document.querySelector('.lib-select__panel--open')).toBeTruthy());
        // One settled frame: the overlay re-positions after first render.
        await new Promise(requestAnimationFrame);
        const box = canvasElement.querySelector('.lib-form-field__box')!.getBoundingClientRect();
        const pane = document
            .querySelector('.lib-select__panel')!
            .closest('.cdk-overlay-pane')!
            .getBoundingClientRect();
        await expect(Math.abs(pane.left - box.left)).toBeLessThanOrEqual(1);
        await expect(Math.abs(pane.width - box.width)).toBeLessThanOrEqual(1);
    },
};

/**
 * `--lib-select-panel-radius` and `--lib-select-option-radius` reshape the
 * open panel and its options; unset they keep 8px and 6px. The panel is
 * portaled into the CDK overlay container, so it inherits these from the
 * document or its `.lib-select-overlay` pane, never from the trigger's
 * ancestors: the play sets them on the pane. Real browser, because jsdom does
 * not resolve `var()`; the pane is outside the VRT crop, so no baseline.
 */
export const ShapeTokens: Story = {
    parameters: { playGate: true, vrt: { disable: true } },
    play: async ({ canvasElement }) => {
        const { expect, userEvent, waitFor } = await import('storybook/test');
        await userEvent.click(canvasElement.querySelector<HTMLInputElement>('.lib-select__trigger')!);
        await waitFor(() => expect(document.querySelector('.lib-select__panel--open')).toBeTruthy());
        const panel = document.querySelector<HTMLElement>('.lib-select__panel--open')!;
        const option = panel.querySelector<HTMLElement>('.lib-option')!;
        const radius = (el: Element) => getComputedStyle(el).borderTopLeftRadius;
        await expect(radius(panel)).toBe('8px');
        await expect(radius(option)).toBe('6px');

        const pane = panel.closest<HTMLElement>('.lib-select-overlay')!;
        pane.style.setProperty('--lib-select-panel-radius', '2px');
        pane.style.setProperty('--lib-select-option-radius', '1px');
        await expect(radius(panel)).toBe('2px');
        await expect(radius(option)).toBe('1px');
    },
};

/**
 * Escape inside an open select must close only the select, never the
 * containing dialog (refactor-2026-07 bug D). The select panel is a real
 * CDK overlay above the dialog, so the overlay keyboard dispatcher hands
 * Escape to it first.
 */
@Component({
    standalone: true,
    selector: 'lib-story-select-in-dialog',
    imports: [DialogModule, LibSelectComponent, LibOptionComponent],
    template: `
        <button type="button" class="open-dialog" (click)="openDialog()">Open dialog</button>
        <ng-template #dialogTpl>
            <div
                class="story-dialog"
                style="background: var(--ui-surface-container-high); color: var(--ui-on-surface); padding: 1.5rem; border-radius: 12px; width: 320px;">
                <h2 style="margin-top: 0;">Edit transaction</h2>
                <lib-select placeholder="Choose an account" aria-label="Account">
                    <lib-option value="checking">Checking</lib-option>
                    <lib-option value="savings">Savings</lib-option>
                </lib-select>
            </div>
        </ng-template>
    `,
})
class SelectInDialogHost {
    private readonly dialog = inject(Dialog);
    private readonly dialogTpl = viewChild.required<TemplateRef<unknown>>('dialogTpl');
    openDialog(): void {
        this.dialog.open(this.dialogTpl());
    }
}

export const EscapeInsideDialog: Story = {
    render: () => ({
        props: {},
        template: `<lib-story-select-in-dialog />`,
        moduleMetadata: { imports: [SelectInDialogHost] },
    }),
    play: async () => {
        const { expect, userEvent, waitFor } = await import('storybook/test');

        await userEvent.click(document.querySelector<HTMLButtonElement>('.open-dialog')!);
        await waitFor(() => expect(document.querySelector('.story-dialog')).toBeTruthy(), { timeout: 3000 });

        // Open the select inside the dialog.
        const trigger = document.querySelector<HTMLInputElement>(
            '.story-dialog .lib-select__trigger',
        )!;
        await userEvent.click(trigger);
        await waitFor(
            () => expect(document.querySelector('.lib-select__panel--open')).toBeTruthy(),
            { timeout: 3000 },
        );

        // CDK's dialog/overlay handlers check the legacy `event.keyCode`,
        // which userEvent.keyboard leaves at 0 — dispatch full-fidelity
        // events so the escapes exercise the real production code path.
        const pressEscape = () =>
            (document.activeElement ?? document.body).dispatchEvent(
                new KeyboardEvent('keydown', {
                    key: 'Escape',
                    code: 'Escape',
                    keyCode: 27,
                    bubbles: true,
                    cancelable: true,
                } as KeyboardEventInit),
            );

        // First Escape: closes the select panel only — dialog stays open.
        pressEscape();
        await waitFor(
            async () => {
                await expect(document.querySelector('.lib-select__panel--open')).toBeFalsy();
                await expect(document.querySelector('.story-dialog')).toBeTruthy();
            },
            { timeout: 3000 },
        );

        // Second Escape: now the dialog closes.
        pressEscape();
        await waitFor(() => expect(document.querySelector('.story-dialog')).toBeFalsy(), { timeout: 3000 });
    },
};
