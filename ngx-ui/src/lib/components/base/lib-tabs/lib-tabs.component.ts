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

let nextId = 0;

/**
 * One tab. Projects its content into a deferred `<ng-template>` so only the active
 * panel is rendered. Replaces `mat-tab`.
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
 * Tab group — replaces `mat-tab-group`. ARIA `tablist`/`tab`/`tabpanel` with
 * roving-tabindex arrow-key navigation. Two-way `[(selectedIndex)]`.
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
    imports: [NgTemplateOutlet],
    template: `
        <div class="lib-tabs__list" role="tablist">
            @for (tab of tabs(); track $index; let i = $index) {
                <button
                    type="button"
                    role="tab"
                    class="lib-tabs__tab"
                    [id]="tabId(i)"
                    [class.is-active]="i === selectedIndex()"
                    [attr.aria-selected]="i === selectedIndex()"
                    [attr.aria-controls]="panelId(i)"
                    [attr.tabindex]="i === selectedIndex() ? 0 : -1"
                    (click)="select(i)"
                    (keydown)="onKeydown($event, i)">
                    {{ tab.label() }}
                </button>
            }
        </div>
        @if (activeTab(); as tab) {
            <div
                role="tabpanel"
                class="lib-tabs__panel"
                [id]="panelId(selectedIndex())"
                [attr.aria-labelledby]="tabId(selectedIndex())">
                <ng-container [ngTemplateOutlet]="tab.content()" />
            </div>
        }
    `,
    styleUrl: './lib-tabs.component.scss',
    host: { class: 'lib-tabs' },
})
export class LibTabsComponent {
    protected readonly tabs = contentChildren(LibTabComponent);

    readonly selectedIndexInput = input(0, { transform: numberAttribute, alias: 'selectedIndex' });
    readonly selectedIndexChange = output<number>();

    protected readonly selectedIndex = linkedSignal(() => this.selectedIndexInput());
    protected readonly activeTab = computed(() => this.tabs()[this.selectedIndex()]);

    private readonly uid = nextId++;
    protected tabId = (i: number) => `lib-tab-${this.uid}-${i}`;
    protected panelId = (i: number) => `lib-tabpanel-${this.uid}-${i}`;

    protected select(index: number): void {
        if (index === this.selectedIndex()) return;
        this.selectedIndex.set(index);
        this.selectedIndexChange.emit(index);
    }

    protected onKeydown(event: KeyboardEvent, index: number): void {
        const count = this.tabs().length;
        let next: number | null = null;
        switch (event.key) {
            case 'ArrowRight': next = (index + 1) % count; break;
            case 'ArrowLeft': next = (index - 1 + count) % count; break;
            case 'Home': next = 0; break;
            case 'End': next = count - 1; break;
            default: return;
        }
        event.preventDefault();
        this.select(next);
        const list = event.currentTarget as HTMLElement;
        queueMicrotask(() => {
            list.parentElement
                ?.querySelectorAll<HTMLElement>('.lib-tabs__tab')
                [next!]?.focus();
        });
    }
}
