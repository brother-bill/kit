import {
    ChangeDetectionStrategy,
    Component,
    input,
    output,
    ViewEncapsulation,
    ViewChild,
    AfterViewInit,
} from '@angular/core';
import { MatMenu, MatMenuModule } from '@angular/material/menu';
import { MatIconModule } from '@angular/material/icon';
import { TranslateModule } from '@ngx-translate/core';
import { LibMenuItem, LibMenuClickEvent } from './lib-menu.types';

@Component({
    selector: 'lib-menu',
    standalone: true,
    exportAs: 'libMenu',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [MatMenuModule, MatIconModule, TranslateModule],
    template: `
        <mat-menu
            #innerMenu="matMenu"
            [xPosition]="xPosition()"
            [yPosition]="yPosition()"
            [overlapTrigger]="overlapTrigger()"
            [hasBackdrop]="hasBackdrop()">
            @for (item of items(); track $index) { @if (item.submenu &&
            item.submenu.length > 0) {
            <!-- Item with submenu -->
            <button
                mat-menu-item
                [disabled]="item.disabled"
                [class]="item.class"
                [matMenuTriggerFor]="submenu.matMenu">
                @if (item.icon) {
                <mat-icon>{{ item.icon }}</mat-icon>
                }
                <span>{{ item.label | translate }}</span>
            </button>
            <!-- Recursive submenu -->
            <lib-menu
                #submenu
                [items]="item.submenu"
                (itemClick)="itemClick.emit($event)" />
            } @else {
            <!-- Regular item -->
            <button
                mat-menu-item
                [disabled]="item.disabled"
                [class]="item.class"
                (click)="onItemClick(item)">
                @if (item.icon) {
                <mat-icon>{{ item.icon }}</mat-icon>
                }
                <span>{{ item.label | translate }}</span>
            </button>
            } }
        </mat-menu>
    `,
    styles: [],
})
export class LibMenuComponent implements AfterViewInit {
    @ViewChild('innerMenu', { read: MatMenu, static: true })
    private innerMenuRef!: MatMenu;

    // Menu items configuration
    items = input.required<LibMenuItem[]>();

    // Menu position and behavior
    xPosition = input<'before' | 'after'>('after');
    yPosition = input<'above' | 'below'>('below');
    overlapTrigger = input<boolean>(false);
    hasBackdrop = input<boolean>(true);

    // Event emitted when a menu item is clicked
    itemClick = output<LibMenuClickEvent>();

    // Expose the MatMenu instance for [matMenuTriggerFor]
    get matMenu(): MatMenu {
        return this.innerMenuRef;
    }

    onItemClick(item: LibMenuItem): void {
        this.itemClick.emit({
            item,
            data: item.data,
        });
    }

    ngAfterViewInit() {
        // MatMenu is now available
    }
}
