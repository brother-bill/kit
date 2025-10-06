import { Component, Input } from '@angular/core';
import { MatButton } from '@angular/material/button';

@Component({
    selector: 'lib-mat-button',
    standalone: true,
    imports: [MatButton],
    template: `
        <button mat-raised-button [color]="color" [disabled]="disabled">
            <ng-content></ng-content>
        </button>
    `,
})
export class MaterialButtonComponent {
    @Input() color: 'primary' | 'accent' | 'warn' = 'primary';
    @Input() disabled = false;
}
