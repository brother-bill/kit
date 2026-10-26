import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { LibGameRangeDirective } from './lib-game-range.directive';

@Component({
    standalone: true,
    imports: [LibGameRangeDirective],
    template: `<label for="stake">Stake</label><input id="stake" type="range" libGameRange min="0" max="10" />`,
})
class HostComponent {}

describe('LibGameRangeDirective', () => {
    it('keeps the native range input and adds the game look', () => {
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const input = (fixture.nativeElement as HTMLElement).querySelector('input')!;
        expect(input.type).toBe('range');
        expect(input.classList).toContain('lib-game-range');
    });
});
