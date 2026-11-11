import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import type { TemplateRef } from '@angular/core';
import { ChangeDetectionStrategy, Component, inject, viewChild } from '@angular/core';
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
    render: () => ({
        template: `
            <button type="button" class="focus-start">Start keyboard check</button>
            <lib-form-field style="width:320px;--lib-select-panel-shadow:none;--lib-select-option-active-outline:9px dotted red">
                <lib-label>Account</lib-label>
                <lib-select value="checking" placeholder="Choose an account">
                    <lib-option value="checking">Checking</lib-option>
                    <lib-option value="savings">Savings</lib-option>
                </lib-select>
            </lib-form-field>
        `,
    }),
    play: async ({ canvasElement }) => {
        const { expect, userEvent, waitFor } = await import('storybook/test');
        const root = document.documentElement;
        const rootStyle = root.getAttribute('style');
        let pane: HTMLElement | undefined;
        let paneStyle: string | null = null;
        try {
            await userEvent.click(canvasElement.querySelector<HTMLButtonElement>('.focus-start')!);
            await userEvent.tab();
            await expect(canvasElement.querySelector('.lib-select__trigger')!).toHaveFocus();
            await userEvent.keyboard('{ArrowDown}');
            await waitFor(() => expect(document.querySelector('.lib-select__panel--open')).toBeTruthy());
            const panel = document.querySelector<HTMLElement>('.lib-select__panel--open')!;
            pane = panel.closest<HTMLElement>('.lib-select-overlay')!;
            paneStyle = pane.getAttribute('style');
            const [selected, unselected] = Array.from(panel.querySelectorAll<HTMLElement>('.lib-option'));
            const radius = (el: Element) => getComputedStyle(el).borderTopLeftRadius;
            await userEvent.keyboard('{Home}');
            await waitFor(() => expect(selected).toHaveAttribute('data-active', 'true'));
            await expect(selected).toHaveAttribute('aria-selected', 'true');
            await expect(radius(panel)).toBe('8px');
            await expect(radius(selected)).toBe('6px');
            await expect(getComputedStyle(panel).boxShadow).toBe(
                'rgba(0, 0, 0, 0.2) 0px 4px 6px -1px, rgba(0, 0, 0, 0.15) 0px 2px 4px -2px',
            );
            await expect(getComputedStyle(selected).outlineStyle).toBe('none');
            const bar = getComputedStyle(selected).boxShadow;
            await expect(bar).toContain('inset');
            await expect(bar).toContain('3px');
            const selectedText = getComputedStyle(selected).color;
            const bounds = panel.getBoundingClientRect();
            const probe = document.createElement('span');
            probe.style.backgroundColor = 'var(--ui-surface-container-highest)';
            pane.append(probe);
            const activeBackground = getComputedStyle(probe).backgroundColor;
            probe.remove();
            await waitFor(() => expect(getComputedStyle(selected).backgroundColor).toBe(activeBackground));

            await userEvent.keyboard('{End}');
            await waitFor(() => expect(unselected).toHaveAttribute('data-active', 'true'));
            await expect(getComputedStyle(unselected).outlineStyle).toBe('none');
            await waitFor(() => expect(getComputedStyle(unselected).backgroundColor).toBe(activeBackground));
            await userEvent.keyboard('{Home}');
            await waitFor(() => expect(selected).toHaveAttribute('data-active', 'true'));

            // Trigger ancestor overrides above cannot reach the overlay; document values can.
            root.style.setProperty('--lib-select-panel-shadow', 'none');
            root.style.setProperty('--lib-select-option-active-outline', '2px solid rgb(123, 45, 67)');
            await expect(getComputedStyle(panel).boxShadow).toBe('none');
            const assertActiveOutline = async (option: HTMLElement, color = 'rgb(123, 45, 67)') => {
                const style = getComputedStyle(option);
                await expect(style.outlineStyle).toBe('solid');
                await expect(style.outlineWidth).toBe('2px');
                await expect(style.outlineColor).toBe(color);
                await expect(style.outlineOffset).toBe('-4px');
            };
            await assertActiveOutline(selected);
            await expect(getComputedStyle(selected).boxShadow).toBe(bar);
            await expect(getComputedStyle(selected).color).toBe(selectedText);
            pane.style.setProperty('--lib-select-panel-shadow', 'rgb(12, 34, 56) 4px 4px 0px 0px');
            pane.style.setProperty('--lib-select-panel-radius', '2px');
            pane.style.setProperty('--lib-select-option-radius', '1px');
            // Override the document outline on the pane too.
            pane.style.setProperty('--lib-select-option-active-outline', '2px solid rgb(67, 45, 123)');
            await assertActiveOutline(selected, 'rgb(67, 45, 123)');
            await expect(getComputedStyle(panel).boxShadow).toBe('rgb(12, 34, 56) 4px 4px 0px 0px');
            await expect(radius(panel)).toBe('2px');
            await expect(radius(selected)).toBe('1px');
            await expect(panel.getBoundingClientRect().width).toBe(bounds.width);
            await expect(panel.getBoundingClientRect().height).toBe(bounds.height);
            await userEvent.keyboard('{End}');
            await waitFor(() => expect(unselected).toHaveAttribute('data-active', 'true'));
            await expect(unselected).toHaveAttribute('aria-selected', 'false');
            await expect(selected).toHaveAttribute('aria-selected', 'true');
            await assertActiveOutline(unselected, 'rgb(67, 45, 123)');
            await waitFor(() => expect(getComputedStyle(unselected).backgroundColor).toBe(activeBackground));
            await expect(getComputedStyle(unselected).boxShadow).toBe('none');
            await expect(getComputedStyle(selected).outlineStyle).toBe('none');
            await expect(getComputedStyle(selected).boxShadow).toBe(bar);
        } finally {
            if (rootStyle === null) root.removeAttribute('style');
            else root.setAttribute('style', rootStyle);
            if (pane) {
                if (paneStyle === null) pane.removeAttribute('style');
                else pane.setAttribute('style', paneStyle);
            }
            (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', {
                key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, cancelable: true,
            } as KeyboardEventInit));
            await waitFor(() => expect(document.querySelector('.lib-select__panel--open')).toBeFalsy());
        }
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
    changeDetection: ChangeDetectionStrategy.OnPush,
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
