import {
    ChangeDetectionStrategy,
    Component,
    InjectionToken,
    ViewEncapsulation,
    booleanAttribute,
    inject,
    input,
    linkedSignal,
    output,
} from '@angular/core';
import { LibIconComponent } from '../lib-icon/lib-icon.component';

let nextId = 0;

/** What a {@link LibExpansionPanelHeaderComponent} needs from its panel. */
export interface LibExpansionPanel {
    readonly headerId: string;
    readonly bodyId: string;
    expanded(): boolean;
    toggle(): void;
}

export const LIB_EXPANSION_PANEL = new InjectionToken<LibExpansionPanel>('LIB_EXPANSION_PANEL');

/**
 * Independent collapsible panel — replaces `mat-expansion-panel` (no accordion
 * single-open coordination, matching how the repo uses it). The body is only in
 * the DOM while expanded. `--ui-*` themed.
 *
 * @example
 * ```html
 * <lib-expansion-panel [expanded]="true">
 *   <lib-expansion-panel-header><lib-panel-title>Raw data</lib-panel-title></lib-expansion-panel-header>
 *   <pre>…</pre>
 * </lib-expansion-panel>
 * ```
 */
@Component({
    selector: 'lib-expansion-panel',
    standalone: true,
    exportAs: 'libExpansionPanel',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <ng-content select="lib-expansion-panel-header" />
        @if (expanded()) {
            <div
                class="lib-expansion-panel__body"
                role="region"
                [id]="bodyId"
                [attr.aria-labelledby]="headerId">
                <ng-content />
            </div>
        }
    `,
    styleUrl: './lib-expansion-panel.component.scss',
    host: { class: 'lib-expansion-panel', '[class.is-expanded]': 'expanded()' },
    providers: [{ provide: LIB_EXPANSION_PANEL, useExisting: LibExpansionPanelComponent }],
})
export class LibExpansionPanelComponent implements LibExpansionPanel {
    readonly expandedInput = input(false, { transform: booleanAttribute, alias: 'expanded' });
    readonly expandedChange = output<boolean>();

    readonly expanded = linkedSignal(() => this.expandedInput());

    private readonly uid = nextId++;
    readonly headerId = `lib-exp-header-${this.uid}`;
    readonly bodyId = `lib-exp-body-${this.uid}`;

    toggle(): void {
        this.expanded.update(v => !v);
        this.expandedChange.emit(this.expanded());
    }
}

/** Clickable header for {@link LibExpansionPanelComponent}. Replaces `mat-expansion-panel-header`. */
@Component({
    selector: 'lib-expansion-panel-header',
    standalone: true,
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [LibIconComponent],
    template: `
        <button
            type="button"
            class="lib-expansion-panel__header"
            [id]="panel.headerId"
            [attr.aria-expanded]="panel.expanded()"
            [attr.aria-controls]="panel.bodyId"
            (click)="panel.toggle()">
            <span class="lib-expansion-panel__header-content"><ng-content /></span>
            <lib-icon
                class="lib-expansion-panel__chevron"
                [class.is-open]="panel.expanded()"
                name="expand_more" />
        </button>
    `,
    host: { class: 'lib-expansion-panel-header' },
})
export class LibExpansionPanelHeaderComponent {
    protected readonly panel = inject(LIB_EXPANSION_PANEL);
}

/** Title slot inside a header. Replaces `mat-panel-title`. */
@Component({
    selector: 'lib-panel-title',
    standalone: true,
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `<ng-content />`,
    host: { class: 'lib-panel-title' },
})
export class LibPanelTitleComponent {}
