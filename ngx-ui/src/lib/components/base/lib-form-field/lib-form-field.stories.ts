import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibFormFieldComponent } from './lib-form-field.component';
import { LibInputDirective } from './lib-input.directive';
import {
    LibLabelComponent,
    LibHintComponent,
    LibErrorComponent,
    LibPrefixDirective,
    LibSuffixDirective,
} from './lib-form-field-parts';
import { LibIconComponent } from '../lib-icon/lib-icon.component';

/**
 * `lib-form-field` is the outlined container (floating label, focus ring, hint/error
 * subscript, prefix/suffix slots) that wraps a control implementing
 * `LIB_FORM_FIELD_CONTROL` — here a native `<input libInput>`. The projected
 * `<lib-label>` is wired to the control's id, so the input is always labelled.
 */
const meta: Meta<LibFormFieldComponent> = {
    title: 'Base/Form Field',
    component: LibFormFieldComponent,
    tags: ['autodocs'],
    decorators: [
        moduleMetadata({
            imports: [
                LibInputDirective,
                LibLabelComponent,
                LibHintComponent,
                LibErrorComponent,
                LibPrefixDirective,
                LibSuffixDirective,
                LibIconComponent,
            ],
        }),
    ],
    argTypes: {
        reserveSubscript: {
            control: 'boolean',
            description: 'Reserve subscript space even when empty (prevents layout shift)',
        },
    },
    args: { reserveSubscript: true },
    render: (args) => ({
        props: args,
        template: `
            <lib-form-field [reserveSubscript]="reserveSubscript" style="width: 320px;">
                <lib-label>Email</lib-label>
                <input libInput type="email" placeholder="you@example.com" />
                <lib-hint>We never share it</lib-hint>
            </lib-form-field>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibFormFieldComponent>;

/**
 * Reads the effective `::placeholder` colour off a control. Returns the
 * computed string so a caller can assert on transparency either way.
 */
async function placeholderColor(el: Element): Promise<string> {
    return getComputedStyle(el, '::placeholder').color;
}

const TRANSPARENT = /transparent|rgba\([^)]*,\s*0\)/;

export const Default: Story = {
    /**
     * The other half of the NoLabelPlaceholderOnly guard below: a LABELLED
     * single-line field must keep hiding its placeholder at rest, because the
     * resting label sits in the same place. Only the label-less case was
     * guarded, so nothing would have caught the policy being inverted.
     */
    play: async ({ canvasElement }) => {
        const { expect, waitFor } = await import('storybook/test');
        const input = canvasElement.querySelector<HTMLInputElement>('input.lib-input');
        await waitFor(async () => {
            await expect(await placeholderColor(input!)).toMatch(TRANSPARENT);
        });
    },
};

export const WithPrefixAndSuffix: Story = {
    render: (args) => ({
        props: args,
        template: `
            <lib-form-field [reserveSubscript]="reserveSubscript" style="width: 320px;">
                <lib-label>Amount</lib-label>
                <lib-icon libPrefix name="attach_money" />
                <input libInput type="number" placeholder="0.00" />
                <lib-icon libSuffix name="info" />
                <lib-hint>Pre-tax total</lib-hint>
            </lib-form-field>
        `,
    }),
};

export const Required: Story = {
    render: (args) => ({
        props: args,
        template: `
            <lib-form-field [reserveSubscript]="reserveSubscript" style="width: 320px;">
                <lib-label>Full name</lib-label>
                <input libInput required placeholder="Ada Lovelace" />
                <lib-hint>Shown as the asterisk on the label</lib-hint>
            </lib-form-field>
        `,
    }),
};

/**
 * Label-less usage (search/command bars): the placeholder is the only
 * affordance and must stay visible in the resting state. Regression story
 * for refactor-2026-07 bug I, where the floating-label placeholder-hiding
 * rule made it permanently transparent.
 */
export const NoLabelPlaceholderOnly: Story = {
    render: (args) => ({
        props: args,
        template: `
            <lib-form-field [reserveSubscript]="reserveSubscript" style="width: 320px;">
                <input libInput placeholder="Ask about your transactions" aria-label="Ask about your transactions" />
            </lib-form-field>
        `,
    }),
    play: async ({ canvasElement }) => {
        const { expect, waitFor } = await import('storybook/test');
        const input = canvasElement.querySelector<HTMLInputElement>('input.lib-input');
        await waitFor(async () => {
            // Must not be transparent while resting with no label to float.
            await expect(await placeholderColor(input!)).not.toMatch(TRANSPARENT);
        });
    },
};

/**
 * Multi-line usage. A textarea gets its own box/label geometry: the box
 * top-aligns, the resting label sits on the first line of text, and floating
 * lifts it onto the outline instead of a flat 24px from the box's centre —
 * which on a 3-row control landed it in the middle of the body, on top of the
 * placeholder it had just revealed.
 *
 * Also the resize-grip case: the control is inset from the outline so the
 * native grip in its bottom-right corner is not sitting on the border or
 * inside the 8px corner radius.
 */
export const Textarea: Story = {
    render: (args) => ({
        props: args,
        template: `
            <lib-form-field [reserveSubscript]="reserveSubscript" style="width: 360px;">
                <lib-label>Task</lib-label>
                <textarea
                    libInput
                    rows="3"
                    placeholder="Give the whole task up front — nobody is there to answer questions mid-run."></textarea>
                <lib-hint>Handed to the agent verbatim.</lib-hint>
            </lib-form-field>
        `,
    }),
    play: async ({ canvasElement }) => {
        const { expect, waitFor } = await import('storybook/test');
        const field = canvasElement.querySelector<HTMLElement>('lib-form-field');
        const textarea = canvasElement.querySelector<HTMLTextAreaElement>('textarea.lib-input');
        await waitFor(async () => {
            // The variant has to be detected from the control's type, with no
            // modifier class asked of the consumer.
            await expect(field!.classList.contains('lib-form-field--textarea')).toBe(true);
            // Resting: the label is ON the first line, so the placeholder
            // stays hidden exactly as it does for a single-line field.
            await expect(await placeholderColor(textarea!)).toMatch(TRANSPARENT);
        });
    },
};

/**
 * The state the bug report was about: focused, empty, so the label floats and
 * the placeholder is revealed. The two must not occupy the same line.
 */
export const TextareaFocused: Story = {
    ...Textarea,
    play: async ({ canvasElement }) => {
        const { expect, waitFor } = await import('storybook/test');
        const field = canvasElement.querySelector<HTMLElement>('lib-form-field');
        const label = canvasElement.querySelector<HTMLElement>('.lib-form-field__label');
        const box = canvasElement.querySelector<HTMLElement>('.lib-form-field__box');
        const textarea = canvasElement.querySelector<HTMLTextAreaElement>('textarea.lib-input');
        textarea!.focus();
        await waitFor(async () => {
            await expect(field!.classList.contains('lib-form-field--floating')).toBe(true);
            // Revealed, and readable rather than transparent.
            await expect(await placeholderColor(textarea!)).not.toMatch(TRANSPARENT);
            // Notched onto the box's TOP outline. The flat 24px-from-centre
            // lift put this ~45px lower — mid-body, over the placeholder's
            // first line — on a 3-row control.
            const labelBox = label!.getBoundingClientRect();
            const boxBox = box!.getBoundingClientRect();
            const labelCentre = labelBox.top + labelBox.height / 2;
            await expect(Math.abs(labelCentre - boxBox.top)).toBeLessThan(4);
        });
    },
};

/**
 * Hint rhythm. The subscript strip is always reserved, so a field with no
 * hint ends with a gap and a field WITH one spends that band on the text —
 * which made stacked hinted fields read as touching. The gap under a
 * populated subscript is the library's, not each consumer's grid's.
 */
export const StackedWithHints: Story = {
    render: (args) => ({
        props: args,
        template: `
            <div style="display: grid; gap: 4px; width: 360px;">
                <lib-form-field [reserveSubscript]="reserveSubscript">
                    <lib-label>Branch</lib-label>
                    <input libInput placeholder="fleet/pmd-boss-rework" />
                    <lib-hint>The agent is told to work on it.</lib-hint>
                </lib-form-field>
                <lib-form-field [reserveSubscript]="reserveSubscript">
                    <lib-label>Turn cap</lib-label>
                    <input libInput type="number" placeholder="no cap" />
                    <lib-hint>Cost grows with the square of run length.</lib-hint>
                </lib-form-field>
                <lib-form-field [reserveSubscript]="reserveSubscript">
                    <lib-label>Leases</lib-label>
                    <textarea libInput rows="2" placeholder="repo:singularity:apps/pmd-online/**"></textarea>
                    <lib-hint>One per line.</lib-hint>
                </lib-form-field>
            </div>
        `,
    }),
};

/**
 * Date-like inputs at rest. An empty `type="date"` is not blank — the browser
 * draws `mm/dd/yyyy` in the text box — so a resting label sat on top of it
 * until focus (the optional Target date in tt-budget's New goal dialog). The
 * label floats from the start for date, datetime-local, month, time and week;
 * the text types above still rest.
 */
export const EmptyDate: Story = {
    render: (args) => ({
        props: args,
        template: `
            <div style="display: grid; gap: 8px; width: 320px;">
                <lib-form-field [reserveSubscript]="reserveSubscript">
                    <lib-label>Target date</lib-label>
                    <input libInput type="date" />
                    <lib-hint>Optional</lib-hint>
                </lib-form-field>
                <lib-form-field [reserveSubscript]="reserveSubscript">
                    <lib-label>Reminder time</lib-label>
                    <input libInput type="time" />
                </lib-form-field>
            </div>
        `,
    }),
    play: async ({ canvasElement }) => {
        const { expect, waitFor } = await import('storybook/test');
        const fields = canvasElement.querySelectorAll<HTMLElement>('lib-form-field');
        await waitFor(async () => {
            for (const field of Array.from(fields)) {
                await expect(field.classList.contains('lib-form-field--floating')).toBe(true);
            }
        });
    },
};

/**
 * `--lib-form-field-radius` reshapes the outlined box (and so the focus ring
 * drawn inside it); unset it keeps 8px. Asserted in a real browser because
 * jsdom does not resolve `var()`; the themed host is not a look, so no VRT
 * baseline.
 */
export const ShapeTokens: Story = {
    parameters: { playGate: true, vrt: { disable: true } },
    render: (args) => ({
        props: args,
        template: `
            <div style="display: grid; gap: 8px; width: 320px;">
                <lib-form-field class="default-field" [reserveSubscript]="reserveSubscript">
                    <lib-label>Default</lib-label>
                    <input libInput />
                </lib-form-field>
                <div style="--lib-form-field-radius: 0px;">
                    <lib-form-field class="themed-field" [reserveSubscript]="reserveSubscript">
                        <lib-label>Themed</lib-label>
                        <input libInput />
                    </lib-form-field>
                </div>
            </div>
        `,
    }),
    play: async ({ canvasElement }) => {
        const { expect } = await import('storybook/test');
        const radius = (cls: string) =>
            getComputedStyle(canvasElement.querySelector(`.${cls} .lib-form-field__box`)!)
                .borderTopLeftRadius;
        await expect(radius('default-field')).toBe('8px');
        await expect(radius('themed-field')).toBe('0px');
    },
};
