import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, it, expect } from 'vitest';
import {
    LibExpansionPanelComponent,
    LibExpansionPanelHeaderComponent,
    LibPanelTitleComponent,
} from './lib-expansion-panel.component';

@Component({
    standalone: true,
    imports: [
        LibExpansionPanelComponent,
        LibExpansionPanelHeaderComponent,
        LibPanelTitleComponent,
    ],
    template: `
        <lib-expansion-panel [expanded]="open">
            <lib-expansion-panel-header><lib-panel-title>Title</lib-panel-title></lib-expansion-panel-header>
            <p class="body">Body content</p>
        </lib-expansion-panel>
    `,
})
class HostComponent {
    open = false;
}

describe('LibExpansionPanelComponent', () => {
    const make = (open = false) => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.open = open;
        fixture.detectChanges();
        return fixture;
    };

    it('keeps the body out of the DOM while collapsed', () => {
        const fixture = make(false);
        expect(fixture.nativeElement.querySelector('.body')).toBeNull();
        const header = fixture.nativeElement.querySelector(
            '.lib-expansion-panel__header',
        ) as HTMLButtonElement;
        expect(header.getAttribute('aria-expanded')).toBe('false');
    });

    it('toggles the body in on header click', () => {
        const fixture = make(false);
        const header = fixture.nativeElement.querySelector(
            '.lib-expansion-panel__header',
        ) as HTMLButtonElement;
        header.click();
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.body')).toBeTruthy();
        expect(header.getAttribute('aria-expanded')).toBe('true');
    });

    it('renders expanded when [expanded]=true', () => {
        const fixture = make(true);
        expect(fixture.nativeElement.querySelector('.body')).toBeTruthy();
    });
});
