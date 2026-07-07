import {
    ChangeDetectionStrategy,
    Component,
    TemplateRef,
    ViewEncapsulation,
    computed,
    contentChildren,
    input,
    linkedSignal,
    numberAttribute,
    output,
    viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Tab, TabContent, TabList, TabPanel, Tabs } from '@angular/aria/tabs';

/**
 * One tab. Projects its content into a deferred `<ng-template>` so only the active
 * panel is rendered.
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
            <div
                class="lib-tabs__list"
                ngTabList
                [wrap]="true"
                [selectedTab]="selectedValue()"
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
            @for (tab of tabs(); track $index; let i = $index) {
                <!-- preserveContent=false keeps the old contract: only the
                     active panel's content exists in the DOM. -->
                <div
                    class="lib-tabs__panel"
                    ngTabPanel
                    [value]="'' + i"
                    [preserveContent]="false">
                    <ng-template ngTabContent>
                        <ng-container [ngTemplateOutlet]="tab.content()" />
                    </ng-template>
                </div>
            }
        </div>
    `,
    styleUrl: './lib-tabs.component.scss',
    host: { class: 'lib-tabs' },
})
export class LibTabsComponent {
    protected readonly tabs = contentChildren(LibTabComponent);

    // eslint-disable-next-line @angular-eslint/no-input-rename -- established public binding name
    readonly selectedIndexInput = input(0, { transform: numberAttribute, alias: 'selectedIndex' });
    readonly selectedIndexChange = output<number>();

    protected readonly selectedIndex = linkedSignal(() => this.selectedIndexInput());
    /** Aria selects by value; we use the stringified index. */
    protected readonly selectedValue = computed(() => '' + this.selectedIndex());

    protected onSelectedValueChange(value: unknown): void {
        const index = Number(value);
        if (Number.isNaN(index) || index === this.selectedIndex()) return;
        this.selectedIndex.set(index);
        this.selectedIndexChange.emit(index);
    }
}
