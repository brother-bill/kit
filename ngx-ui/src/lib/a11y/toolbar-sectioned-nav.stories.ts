import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import {
    LibRovingToolbarDirective,
    LibRovingToolbarItemDirective,
} from '../directives/lib-roving-toolbar.directive';
import { LibIconRailComponent } from '../components/base/lib-icon-rail';
import { LibIconComponent } from '../components/base/lib-icon/lib-icon.component';
import {
    LibHoverCardComponent,
    LibHoverCardTriggerDirective,
} from '../components/base/lib-hover-card';

/**
 * Regression harness for LibRovingToolbarDirective in the exact structure
 * tt-budget's category carousel uses: items nested in section wrapper divs
 * from nested `@for` loops, inside an icon-rail scroll viewport, with one
 * shared hover card opened by every trigger's focus. (Angular Aria's
 * ngToolbar failed here — it never resyncs its roving state on external
 * focus, e.g. the hover card's pin/close focus restore.)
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

@Component({
    selector: 'lib-story-toolbar-sectioned',
    imports: [
        LibRovingToolbarDirective,
        LibRovingToolbarItemDirective,
        LibIconRailComponent,
        LibIconComponent,
        LibHoverCardComponent,
        LibHoverCardTriggerDirective,
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <lib-icon-rail prevLabel="Scroll back" nextLabel="Scroll forward">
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
                                    [libHoverCardTrigger]="card"
                                    (focus)="active.set(item.label)"
                                    (pointerenter)="active.set(item.label)"
                                    (keydown.tab)="tabIntoCard($event, card)"
                                    style="padding: 8px 12px;">
                                    {{ item.label }}
                                </button>
                            }
                        </div>
                    </div>
                }
            </div>
        </lib-icon-rail>

        <!-- Decoy tab stop between rail and panel (mirrors the app's rail
             scroll buttons): if Tab from a card lands HERE, the
             (keydown.tab) handler did not fire and native order won. -->
        <button type="button" data-probe-decoy style="margin-top: 8px;">Decoy stop</button>

        <!-- Panel content mirrors the app's category hover card: focusable
             scrollable transaction region FIRST, then the actions button. -->
        <lib-hover-card #card [ariaLabel]="active() ?? ''">
            @if (active(); as label) {
                <div style="padding: 12px; min-width: 200px;" data-probe-card>
                    <!-- Leading icon matters: the sprite's <svg><use href> once
                         matched the tabbable query's bare [href] and silently
                         swallowed focus (refused by SVG) — keep an icon FIRST
                         so the harness guards that selector bug. -->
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
                    <button type="button" data-probe-setcap style="display: block; margin-top: 8px;">
                        Set cap
                    </button>
                </div>
            }
        </lib-hover-card>
    `,
})
class StoryToolbarSectionedComponent {
    protected readonly sections = SECTIONS;
    protected readonly active = signal<string | null>(null);
    protected readonly txRows = [1, 2, 3, 4, 5, 6, 7, 8];

    /** Rail = one Tab stop → Tab enters the open panel (see the carousel). */
    protected tabIntoCard(event: Event, card: LibHoverCardComponent): void {
        const key = event as KeyboardEvent;
        if (key.shiftKey || !card.isOpen()) return;
        const trigger = key.target instanceof HTMLElement ? key.target : null;
        if (trigger && card.pinAndFocus(trigger)) {
            key.preventDefault();
        }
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
