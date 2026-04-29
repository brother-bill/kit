import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { describe, it, expect } from 'vitest';
import { LibInputClearDirective } from './lib-input-clear.directive';

@Component({
    standalone: true,
    imports: [LibInputClearDirective, ReactiveFormsModule],
    template: `
        <input [formControl]="ctrl" />
        <button type="button" [libInputClear]="ctrl" (cleared)="cleared = true">×</button>
    `,
})
class HostComponent {
    ctrl = new FormControl<string | null>('initial');
    cleared = false;
}

describe('LibInputClearDirective', () => {
    it('clears an AbstractControl on click', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();

        expect(fixture.componentInstance.ctrl.value).toBe('initial');
        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
        button.click();
        expect(fixture.componentInstance.ctrl.value).toBeNull();
    });

    it('emits cleared event when clicked', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();

        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
        button.click();
        expect(fixture.componentInstance.cleared).toBe(true);
    });

    it('clears a native HTMLInputElement on click', () => {
        @Component({
            standalone: true,
            imports: [LibInputClearDirective],
            template: `
                <input #i value="hi" />
                <button type="button" [libInputClear]="i">×</button>
            `,
        })
        class NativeHost {}

        TestBed.configureTestingModule({ imports: [NativeHost] });
        const fixture = TestBed.createComponent(NativeHost);
        fixture.detectChanges();

        const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
        expect(input.value).toBe('hi');
        button.click();
        expect(input.value).toBe('');
    });
});
