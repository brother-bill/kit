import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { LibToolbarComponent } from './lib-toolbar.component';

@Component({
    standalone: true,
    imports: [LibToolbarComponent],
    template: `<lib-toolbar><span class="slot">Toolbar slot content</span></lib-toolbar>`,
})
class HostComponent {}

describe('LibToolbarComponent', () => {
    it('renders a <header> with role="banner"', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const header = fixture.nativeElement.querySelector('header.lib-toolbar') as HTMLElement;
        expect(header).not.toBeNull();
        expect(header.getAttribute('role')).toBe('banner');
    });

    it('projects content into the toolbar', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const header = fixture.nativeElement.querySelector('header.lib-toolbar') as HTMLElement;
        expect(header.textContent).toContain('Toolbar slot content');
        expect(header.querySelector('.slot')).not.toBeNull();
    });

    it('mounts standalone without errors and without inputs', () => {
        TestBed.configureTestingModule({ imports: [LibToolbarComponent] });
        const fixture = TestBed.createComponent(LibToolbarComponent);
        expect(() => fixture.detectChanges()).not.toThrow();
        const header = fixture.nativeElement.querySelector('header.lib-toolbar') as HTMLElement;
        expect(header).not.toBeNull();
    });
});
