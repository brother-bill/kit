import {
    ChangeDetectionStrategy,
    Component,
    ViewEncapsulation,
} from '@angular/core';

@Component({
    selector: 'lib-toolbar',
    standalone: true,
    exportAs: 'libToolbar',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <header class="lib-toolbar" role="banner">
            <ng-content />
        </header>
    `,
    styles: [
        `
            .lib-toolbar {
                display: flex;
                align-items: center;
                height: var(--toolbar-height, 64px);
                padding: 0 var(--spacing-md, 1rem);
                /* No background - inherits from parent sidenav layout */
                color: var(--mat-sys-on-surface);
                gap: var(--spacing-md, 1rem);
            }
        `,
    ],
})
export class LibToolbarComponent {}
