import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { LibIconComponent } from './lib-icon.component';

@Component({
    standalone: true,
    imports: [LibIconComponent],
    template: `<lib-icon [name]="name()" [ariaLabel]="ariaLabel()" />`,
})
class HostComponent {
    name = signal('delete');
    ariaLabel = signal('');
}

describe('LibIconComponent', () => {
    const setup = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        return {
            fixture,
            host: () => fixture.nativeElement.querySelector('lib-icon') as HTMLElement,
            use: () => fixture.nativeElement.querySelector('use') as SVGUseElement,
        };
    };

    it('references the sprite symbol for the given name', () => {
        const { fixture, use } = setup();
        fixture.detectChanges();
        expect(use().getAttribute('href')).toBe('#mi-delete');
    });

    it('updates the reference when the name changes', () => {
        const { fixture, use } = setup();
        fixture.componentInstance.name.set('close');
        fixture.detectChanges();
        expect(use().getAttribute('href')).toBe('#mi-close');
    });

    it('is decorative (aria-hidden, no role) by default', () => {
        const { fixture, host } = setup();
        fixture.detectChanges();
        expect(host().getAttribute('aria-hidden')).toBe('true');
        expect(host().hasAttribute('role')).toBe(false);
    });

    it('exposes a labelled img when ariaLabel is set', () => {
        const { fixture, host } = setup();
        fixture.componentInstance.ariaLabel.set('Delete');
        fixture.detectChanges();
        expect(host().getAttribute('role')).toBe('img');
        expect(host().getAttribute('aria-label')).toBe('Delete');
        expect(host().hasAttribute('aria-hidden')).toBe(false);
    });

    it('injects the sprite into the document exactly once', () => {
        const { fixture } = setup();
        fixture.detectChanges();
        const hosts = document.querySelectorAll('#lib-icon-sprite-host');
        expect(hosts.length).toBe(1);
        expect(document.querySelector('#lib-icon-sprite-host symbol#mi-delete')).not.toBeNull();
    });
});
