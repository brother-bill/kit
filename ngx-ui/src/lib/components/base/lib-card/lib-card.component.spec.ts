import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { describe, it, expect } from 'vitest';
import { LibCardComponent, type LibCardAppearance } from './lib-card.component';

@Component({
    standalone: true,
    imports: [LibCardComponent, MatCardModule],
    template: `
        <lib-card [appearance]="appearance()" [frosted]="frosted()">
            <mat-card-content>Content</mat-card-content>
        </lib-card>
    `,
})
class HostComponent {
    appearance = signal<LibCardAppearance>('outlined');
    frosted = signal(false);
}

describe('LibCardComponent', () => {
    it('forwards appearance to <mat-card> as the matching outlined class', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.appearance.set('outlined');
        fixture.detectChanges();
        const card = fixture.nativeElement.querySelector('mat-card') as HTMLElement;
        expect(card?.classList.contains('mat-mdc-card-outlined')).toBe(true);
    });

    it('toggles the frosted class', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.frosted.set(true);
        fixture.detectChanges();
        const card = fixture.nativeElement.querySelector('mat-card') as HTMLElement;
        expect(card?.classList.contains('lib-card-frosted')).toBe(true);
    });

    it('projects content into <mat-card>', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const card = fixture.nativeElement.querySelector('mat-card') as HTMLElement;
        expect(card?.textContent).toContain('Content');
    });
});
