import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { ChangeDetectionStrategy, Component, type ElementRef, signal, viewChild } from '@angular/core';
import {
    LibRovingToolbarDirective,
    LibRovingToolbarItemDirective,
} from '../directives/lib-roving-toolbar.directive';
import { LibIconComponent } from '../components/base/lib-icon/lib-icon.component';

/**
 * Regression harness for LibRovingToolbarDirective in the structure
 * tt-budget's category carousel used: items nested in section wrapper divs
 * from nested `@for` loops, inside a horizontal scroll viewport, with one
 * shared panel that Tab pins focus into and Close restores focus from.
 * (Angular Aria's ngToolbar failed here — it never resyncs its roving state
 * on external focus, e.g. a panel's pin/close focus restore.)
 * Arrow traversal must follow visual (document) order:
 * Fast Food → Coffee → Gas → Transit → Vacation Fund.
 */
interface ProbeSection {
    key: string;
    caption: string;
    items: { key: string; label: string }[];
}

const SECTIONS: ProbeSection[] = [
    {
        key: 'food',
        caption: 'Food and Drink',
        items: [
            { key: 'fast-food', label: 'Fast Food' },
            { key: 'coffee', label: 'Coffee' },
        ],
    },
    {
        key: 'transport',
        caption: 'Transportation',
        items: [
            { key: 'gas', label: 'Gas' },
            { key: 'transit', label: 'Transit' },
        ],
    },
    {
        key: 'custom',
        caption: '',
        items: [{ key: 'vacation-fund', label: 'Vacation Fund' }],
    },
];

// The harness's plain buttons carry the 24px target-size floor (WCAG 2.5.8)
// themselves: their size is not what this story tests, and the retro look's
// 0.6rem button type left them 22px tall in the theme matrix's axe pass.
@Component({
    selector: 'lib-story-toolbar-sectioned',
    imports: [LibRovingToolbarDirective, LibRovingToolbarItemDirective, LibIconComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div style="overflow-x: auto;">
            <div libRovingToolbar aria-label="Sectioned toolbar probe" style="display: flex; gap: 12px;">
                @for (section of sections; track section.key) {
                    <div style="display: flex; flex-direction: column; gap: 4px;">
                        @if (section.caption) {
                            <span aria-hidden="true" style="font-size: 11px;">{{
                                section.caption
                            }}</span>
                        }
                        <div style="display: flex; gap: 8px;">
                            @for (item of section.items; track item.key) {
                                <button
                                    type="button"
                                    libRovingToolbarItem
                                    [attr.data-probe]="item.key"
                                    (focus)="active.set(item.label)"
                                    (pointerenter)="active.set(item.label)"
                                    (keydown.tab)="tabIntoPanel($event)"
                                    style="padding: 8px 12px; min-height: 24px;">
                                    {{ item.label }}
                                </button>
                            }
                        </div>
                    </div>
                }
            </div>
        </div>

        <!-- Decoy tab stop between toolbar and panel (mirrors the app's
             scroll buttons): if Tab from an item lands HERE, the
             (keydown.tab) handler did not fire and native order won. -->
        <button type="button" data-probe-decoy style="margin-top: 8px; min-height: 24px;">Decoy stop</button>

        <!-- Panel content mirrors the app's category card: focusable
             scrollable transaction region FIRST, then the action buttons. -->
        @if (active(); as label) {
            <div
                #panel
                role="group"
                [attr.aria-label]="label"
                style="padding: 12px; min-width: 200px;"
                data-probe-card>
                <lib-icon name="theaters" />
                <strong>{{ label }}</strong>
                <div
                    role="region"
                    tabindex="0"
                    data-probe-region
                    [attr.aria-label]="'Recent transactions for ' + label"
                    style="max-height: 96px; overflow-y: auto; margin-top: 8px;">
                    @for (n of txRows; track n) {
                        <div style="padding: 2px 0;">Transaction {{ n }} — $12.{{ n }}0</div>
                    }
                </div>
                <button type="button" data-probe-setcap style="display: block; margin-top: 8px; min-height: 24px;">
                    Set cap
                </button>
                <button
                    type="button"
                    data-probe-close
                    (click)="closePanel()"
                    style="display: block; margin-top: 8px; min-height: 24px;">
                    Close
                </button>
            </div>
        }
    `,
})
class StoryToolbarSectionedComponent {
    protected readonly sections = SECTIONS;
    protected readonly active = signal<string | null>(null);
    protected readonly txRows = [1, 2, 3, 4, 5, 6, 7, 8];
    private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
    private trigger: HTMLElement | null = null;

    /** Toolbar = one Tab stop → Tab enters the open panel (see the carousel). */
    protected tabIntoPanel(event: Event): void {
        const key = event as KeyboardEvent;
        const region = this.panel()?.nativeElement.querySelector<HTMLElement>('[data-probe-region]');
        if (key.shiftKey || !region) return;
        this.trigger = key.target instanceof HTMLElement ? key.target : null;
        key.preventDefault();
        region.focus();
    }

    /** External focus restore: the toolbar must re-anchor on the trigger. */
    protected closePanel(): void {
        this.trigger?.focus();
        this.trigger = null;
    }
}

const meta: Meta = {
    title: 'A11y/Toolbar Sectioned Navigation',
    decorators: [moduleMetadata({ imports: [StoryToolbarSectionedComponent] })],
};

export default meta;
type Story = StoryObj;

export const SectionedToolbar: Story = {
    render: () => ({ template: `<lib-story-toolbar-sectioned />` }),
};
