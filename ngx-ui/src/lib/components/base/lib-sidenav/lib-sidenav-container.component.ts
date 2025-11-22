import {
    ChangeDetectionStrategy,
    Component,
    input,
    output,
    ViewEncapsulation,
} from '@angular/core';
import { MatSidenavModule } from '@angular/material/sidenav';

@Component({
    selector: 'lib-sidenav-container',
    standalone: true,
    exportAs: 'libSidenavContainer',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [MatSidenavModule],
    template: `
        <mat-sidenav-container
            [autosize]="autosize()"
            [hasBackdrop]="hasBackdrop()"
            (backdropClick)="backdropClick.emit()">
            <ng-content />
        </mat-sidenav-container>
    `,
    styles: [],
})
export class LibSidenavContainerComponent {
    // Expose common mat-sidenav-container inputs
    autosize = input<boolean>(false);
    hasBackdrop = input<boolean | null>(null);

    // Expose common outputs
    backdropClick = output<void>();
}
