import {
    ChangeDetectionStrategy,
    Component,
    ViewEncapsulation,
} from '@angular/core';
import { MatSidenavModule } from '@angular/material/sidenav';

@Component({
    selector: 'lib-sidenav-content',
    standalone: true,
    exportAs: 'libSidenavContent',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [MatSidenavModule],
    template: `
        <mat-sidenav-content>
            <ng-content />
        </mat-sidenav-content>
    `,
    styles: [],
})
export class LibSidenavContentComponent {}
