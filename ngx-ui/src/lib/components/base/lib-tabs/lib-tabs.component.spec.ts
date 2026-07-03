import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, it, expect } from 'vitest';
import { LibTabsComponent, LibTabComponent } from './lib-tabs.component';

@Component({
    standalone: true,
    imports: [LibTabsComponent, LibTabComponent],
    template: `
        <lib-tabs [(selectedIndex)]="index">
            <lib-tab label="One"><p class="body">First</p></lib-tab>
            <lib-tab label="Two"><p class="body">Second</p></lib-tab>
        </lib-tabs>
    `,
})
class HostComponent {
    index = signal(0);
}

describe('LibTabsComponent', () => {
    const make = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        return fixture;
    };

    it('renders one tab button per lib-tab with the active panel only', () => {
        const fixture = make();
        const tabs = fixture.nativeElement.querySelectorAll('.lib-tabs__tab');
        expect(tabs.length).toBe(2);
        expect(fixture.nativeElement.querySelector('.body').textContent).toBe('First');
    });

    it('clicking a tab switches the active panel and two-way binds the index', () => {
        const fixture = make();
        const tabs = fixture.nativeElement.querySelectorAll(
            '.lib-tabs__tab',
        ) as NodeListOf<HTMLButtonElement>;
        // Angular Aria's TabList selects on pointerdown (a real click implies
        // it; element.click() alone doesn't synthesize pointer events here).
        tabs[1].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        fixture.detectChanges();
        expect(fixture.componentInstance.index()).toBe(1);
        expect(fixture.nativeElement.querySelector('.body').textContent).toBe('Second');
        expect(tabs[1].getAttribute('aria-selected')).toBe('true');
    });

    it('uses ARIA tablist/tab/tabpanel roles', () => {
        const fixture = make();
        expect(fixture.nativeElement.querySelector('[role=tablist]')).toBeTruthy();
        expect(fixture.nativeElement.querySelector('[role=tabpanel]')).toBeTruthy();
    });
});
