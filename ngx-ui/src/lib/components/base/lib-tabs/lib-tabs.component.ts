import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    ElementRef,
    TemplateRef,
    ViewEncapsulation,
    afterNextRender,
    afterRenderEffect,
    booleanAttribute,
    computed,
    contentChildren,
    effect,
    inject,
    input,
    linkedSignal,
    numberAttribute,
    output,
    signal,
    viewChild,
    viewChildren,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Tab, TabContent, TabList, TabPanel, Tabs } from '@angular/aria/tabs';
import { LibDialogRef } from '../../../services/responsive-dialog/lib-dialog-ref';

/** `undefined` means "not set — use the context default"; anything else is a boolean attribute. */
const optionalBoolean = (value: unknown): boolean | undefined =>
    value === undefined || value === null ? undefined : booleanAttribute(value);

/**
 * One tab. Projects its content into a deferred `<ng-template>`: it is created
 * the first time the tab is shown and, unless kept alive, torn down when
 * another tab is selected.
 */
@Component({
    selector: 'lib-tab',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `<ng-template><ng-content /></ng-template>`,
})
export class LibTabComponent {
    /** Tab header label. */
    readonly label = input<string>('');
    /**
     * Keep this panel's content in the DOM (hidden and inert) after the user
     * leaves it, so coming back is instant and keeps its state. Unset follows
     * the group's `stableHeight` — on inside dialogs, off elsewhere.
     */
    readonly keepAlive = input<boolean | undefined, unknown>(undefined, {
        transform: optionalBoolean,
    });
    /** The lazily-rendered body template. */
    readonly content = viewChild.required(TemplateRef);
}

/**
 * Tab group. Built on Angular Aria's tabs primitives (`ngTabs`/`ngTabList`/
 * `ngTab`/`ngTabPanel`): tablist semantics, roving-tabindex arrow keys (with
 * wrap + Home/End), and tab↔panel ARIA wiring all come from Aria. The
 * consumer API is unchanged: two-way `[(selectedIndex)]` with projected
 * `<lib-tab label>` children.
 *
 * **Stable height.** With `stableHeight` on (the default inside a dialog), the
 * panel area never shrinks while mounted: it holds the tallest panel measured
 * so far, so switching tabs does not collapse and regrow the dialog (the new
 * panel's content is created a render after the switch) or flash its
 * scrollbar. Panels also default to `keepAlive`, so a revisited tab is
 * already rendered. The switch itself only fades — height never animates.
 *
 * **Sticky tab list.** With `stickyList` on (also the default inside a
 * dialog), the tab list pins to the top of the scrolling body, so tabbing or
 * scrolling down a long panel never takes the tabs out of view. Labels never
 * wrap ("Active (5)" stays one line); a list too wide for its box scrolls
 * sideways instead.
 *
 * @example
 * ```html
 * <lib-tabs [(selectedIndex)]="tab">
 *   <lib-tab [label]="'Link' | translate"> … </lib-tab>
 *   <lib-tab [label]="'Manual' | translate"> … </lib-tab>
 * </lib-tabs>
 * ```
 */
@Component({
    selector: 'lib-tabs',
    standalone: true,
    exportAs: 'libTabs',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [NgTemplateOutlet, Tabs, TabList, Tab, TabPanel, TabContent],
    template: `
        <div ngTabs>
            <!-- The strip: what a sticky list pins, on its surface. The list
                 inside it scrolls sideways and fades its edges (a mask), and
                 the mask must not fade that surface too. -->
            <div class="lib-tabs__strip">
            <div
                #list
                class="lib-tabs__list"
                ngTabList
                [wrap]="true"
                [selectedTab]="selectedValue()"
                [class.lib-tabs__list--more-before]="moreBefore()"
                [class.lib-tabs__list--more-after]="moreAfter()"
                (scroll)="measureStrip()"
                (selectedTabChange)="onSelectedValueChange($event)">
                @for (tab of tabs(); track $index; let i = $index) {
                    <button
                        type="button"
                        class="lib-tabs__tab"
                        ngTab
                        [value]="'' + i"
                        [class.is-active]="i === selectedIndex()">
                        {{ tab.label() }}
                    </button>
                }
            </div>
            </div>
            <div
                class="lib-tabs__panels"
                [style.min-height.px]="stable() ? minPanelHeight() : null">
                @for (tab of tabs(); track $index; let i = $index) {
                    <!-- Without keepAlive only the active panel's content
                         exists in the DOM (the original contract). -->
                    <div
                        #panel
                        class="lib-tabs__panel"
                        ngTabPanel
                        [value]="'' + i"
                        [preserveContent]="tab.keepAlive() ?? stable()">
                        <ng-template ngTabContent>
                            <ng-container [ngTemplateOutlet]="tab.content()" />
                        </ng-template>
                    </div>
                }
            </div>
        </div>
    `,
    styleUrl: './lib-tabs.component.scss',
    host: {
        class: 'lib-tabs',
        '[class.lib-tabs--stable]': 'stable()',
        '[class.lib-tabs--sticky]': 'sticky()',
    },
})
export class LibTabsComponent {
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

    protected readonly tabs = contentChildren(LibTabComponent);
    private readonly panels = viewChildren<ElementRef<HTMLElement>>('panel');
    private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');

    /**
     * Reserve the tallest panel's height so switching tabs never shrinks the
     * group (see the class note). Unset means on inside a dialog, off
     * elsewhere; an explicit value always wins.
     */
    readonly stableHeight = input<boolean | undefined, unknown>(undefined, {
        transform: optionalBoolean,
    });

    /**
     * Pin the tab list to the top of the scrolling container (see the class
     * note). Unset means on inside a dialog, off elsewhere.
     */
    readonly stickyList = input<boolean | undefined, unknown>(undefined, {
        transform: optionalBoolean,
    });

    /** Opened through ResponsiveDialogService, or projected into a dialog body. */
    private readonly inDialog = signal(inject(LibDialogRef, { optional: true }) !== null);
    protected readonly stable = computed(() => this.stableHeight() ?? this.inDialog());
    protected readonly sticky = computed(() => this.stickyList() ?? this.inDialog());

    /** Tallest visible panel (border box, px) seen during this mount. */
    protected readonly minPanelHeight = signal<number | null>(null);
    /** Width the max was measured at — a reflow to a new width starts over. */
    private measuredWidth = 0;

    // eslint-disable-next-line @angular-eslint/no-input-rename -- established public binding name
    readonly selectedIndexInput = input(0, { transform: numberAttribute, alias: 'selectedIndex' });
    readonly selectedIndexChange = output<number>();

    protected readonly selectedIndex = linkedSignal(() => this.selectedIndexInput());
    /** Aria selects by value; we use the stringified index. */
    protected readonly selectedValue = computed(() => '' + this.selectedIndex());

    /**
     * The strip scrolls sideways and has tabs out of view before / after
     * what it shows. Each fades out its edge (`--more-before/after`): the
     * cue that there is more to scroll to, since the strip's scrollbar is
     * hidden.
     */
    protected readonly moreBefore = signal(false);
    protected readonly moreAfter = signal(false);

    protected measureStrip(): void {
        const list = this.list().nativeElement;
        // |scrollLeft|: it runs negative from the start edge in RTL.
        const scrolled = Math.abs(list.scrollLeft);
        const overflows = list.scrollWidth > list.clientWidth + 1;
        this.moreBefore.set(overflows && scrolled > 1);
        this.moreAfter.set(overflows && scrolled + list.clientWidth < list.scrollWidth - 1);
    }

    constructor() {
        // A tab strip wider than its box scrolls sideways: keep the selected
        // tab in it, so a group opened on its third tab on a phone shows
        // which tab that is. Only the strip scrolls — never the page or the
        // dialog around it, which scrollIntoView would also move.
        afterRenderEffect({
            write: () => {
                const index = this.selectedIndex();
                const list = this.list().nativeElement;
                const tab = list.querySelectorAll<HTMLElement>('.lib-tabs__tab')[index] as
                    | HTMLElement
                    | undefined;
                if (tab && list.scrollWidth > list.clientWidth) {
                    const box = list.getBoundingClientRect();
                    const at = tab.getBoundingClientRect();
                    const start = at.left - box.left + list.scrollLeft;
                    const end = start + at.width;
                    if (start < list.scrollLeft) list.scrollLeft = start;
                    else if (end > list.scrollLeft + list.clientWidth) list.scrollLeft = end - list.clientWidth;
                }
                this.measureStrip();
            },
        });

        // The strip's own width changes (a rotated phone, a resized dialog)
        // can start or end its overflow without a scroll.
        if (typeof ResizeObserver !== 'undefined') {
            const stripObserver = new ResizeObserver(() => this.measureStrip());
            afterNextRender(() => stripObserver.observe(this.list().nativeElement));
            inject(DestroyRef).onDestroy(() => stripObserver.disconnect());
        }

        afterNextRender(() => {
            if (!this.inDialog() && this.host.nativeElement.closest('.lib-dialog__content')) {
                this.inDialog.set(true);
            }
        });

        if (typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(entries => this.onPanelsResized(entries));
        inject(DestroyRef).onDestroy(() => observer.disconnect());
        effect(() => {
            observer.disconnect();
            if (!this.stable()) {
                this.minPanelHeight.set(null);
                return;
            }
            for (const panel of this.panels()) observer.observe(panel.nativeElement);
        });
    }

    private onPanelsResized(entries: readonly ResizeObserverEntry[]): void {
        for (const entry of entries) {
            // Inactive panels are `display: none` (0×0) — nothing to learn.
            if (entry.target.hasAttribute('inert')) continue;
            // Border box: the panel's own padding is part of what must be reserved.
            const box = entry.borderBoxSize[0] as ResizeObserverSize | undefined;
            if (!box || box.inlineSize <= 0) continue;
            const { blockSize: height, inlineSize: width } = box;

            const current = this.minPanelHeight();
            if (width !== this.measuredWidth) {
                // A new width reflows every panel; the old max no longer applies.
                this.measuredWidth = width;
                this.minPanelHeight.set(height);
            } else if (current === null || height > current) {
                this.minPanelHeight.set(height);
            }
        }
    }

    protected onSelectedValueChange(value: unknown): void {
        const index = Number(value);
        if (Number.isNaN(index) || index === this.selectedIndex()) return;
        this.selectedIndex.set(index);
        this.selectedIndexChange.emit(index);
    }
}
