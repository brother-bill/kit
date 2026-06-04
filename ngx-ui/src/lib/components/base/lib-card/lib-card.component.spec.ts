import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import {
    LibCardComponent,
    LibCardContentComponent,
    LibCardHeaderComponent,
    LibCardTitleComponent,
    type LibCardAppearance,
} from './lib-card.component';

@Component({
    standalone: true,
    imports: [
        LibCardComponent,
        LibCardHeaderComponent,
        LibCardTitleComponent,
        LibCardContentComponent,
    ],
    template: `
        <lib-card [appearance]="appearance()" [frosted]="frosted()">
            <lib-card-header><lib-card-title>Title</lib-card-title></lib-card-header>
            <lib-card-content>Content</lib-card-content>
        </lib-card>
    `,
})
class HostComponent {
    appearance = signal<LibCardAppearance>('outlined');
    frosted = signal(false);
}

describe('LibCardComponent', () => {
    it('reflects appearance as the matching modifier class on the host', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.appearance.set('outlined');
        fixture.detectChanges();
        const card = fixture.nativeElement.querySelector('lib-card') as HTMLElement;
        expect(card.classList.contains('lib-card--outlined')).toBe(true);
        expect(card.classList.contains('lib-card--raised')).toBe(false);
    });

    it('switches the modifier class when appearance changes', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.appearance.set('raised');
        fixture.detectChanges();
        const card = fixture.nativeElement.querySelector('lib-card') as HTMLElement;
        expect(card.classList.contains('lib-card--raised')).toBe(true);
        expect(card.classList.contains('lib-card--outlined')).toBe(false);
    });

    it('toggles the frosted class', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.frosted.set(true);
        fixture.detectChanges();
        const card = fixture.nativeElement.querySelector('lib-card') as HTMLElement;
        expect(card.classList.contains('lib-card-frosted')).toBe(true);
    });

    it('projects header, title, and content', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const card = fixture.nativeElement.querySelector('lib-card') as HTMLElement;
        expect(card.querySelector('lib-card-title')?.textContent).toContain('Title');
        expect(card.querySelector('lib-card-content')?.textContent).toContain('Content');
    });
});
