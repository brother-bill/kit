import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { LibChipComponent } from './lib-chip.component';

@Component({
    standalone: true,
    imports: [LibChipComponent],
    template: `<lib-chip [wrap]="wrap()">job #211 · failed, retried · running · 25m ago</lib-chip>`,
})
class HostComponent {
    wrap = signal(false);
}

describe('LibChipComponent', () => {
    const setup = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        return {
            fixture,
            host: fixture.componentInstance,
            chip: () => fixture.nativeElement.querySelector('lib-chip') as HTMLElement,
        };
    };

    it('stays one line by default', () => {
        const { chip } = setup();
        expect(chip().classList).toContain('lib-chip');
        expect(chip().classList).not.toContain('lib-chip--wrap');
    });

    it('opts into wrapping a long label', () => {
        const { fixture, host, chip } = setup();
        host.wrap.set(true);
        fixture.detectChanges();
        expect(chip().classList).toContain('lib-chip--wrap');
    });
});
