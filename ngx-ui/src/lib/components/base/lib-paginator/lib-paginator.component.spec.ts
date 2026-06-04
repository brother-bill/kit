import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, it, expect } from 'vitest';
import { LibPaginatorComponent, type LibPageEvent } from './lib-paginator.component';

@Component({
    standalone: true,
    imports: [LibPaginatorComponent],
    template: `
        <lib-paginator
            [length]="120"
            [pageSize]="25"
            [pageIndex]="0"
            [pageSizeOptions]="[25, 50, 100]"
            (page)="events.push($event)" />
    `,
})
class HostComponent {
    events: LibPageEvent[] = [];
}

describe('LibPaginatorComponent', () => {
    const make = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        return fixture;
    };

    it('renders the 1-based range label', () => {
        const fixture = make();
        const range = fixture.nativeElement.querySelector('.lib-paginator__range') as HTMLElement;
        expect(range.textContent?.trim()).toBe('1 – 25 of 120');
    });

    it('next advances the page and emits a LibPageEvent', () => {
        const fixture = make();
        const next = fixture.nativeElement.querySelectorAll(
            '.lib-paginator__nav',
        )[1] as HTMLButtonElement;
        next.click();
        fixture.detectChanges();
        const evt = fixture.componentInstance.events.at(-1)!;
        expect(evt.pageIndex).toBe(1);
        expect(evt.previousPageIndex).toBe(0);
        expect(evt.pageSize).toBe(25);
        const range = fixture.nativeElement.querySelector('.lib-paginator__range') as HTMLElement;
        expect(range.textContent?.trim()).toBe('26 – 50 of 120');
    });

    it('disables previous on the first page', () => {
        const fixture = make();
        const prev = fixture.nativeElement.querySelectorAll(
            '.lib-paginator__nav',
        )[0] as HTMLButtonElement;
        expect(prev.disabled).toBe(true);
    });
});
