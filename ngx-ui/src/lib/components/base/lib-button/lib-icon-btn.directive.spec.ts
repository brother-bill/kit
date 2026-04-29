import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { LibBtnDirective } from './lib-btn.directive';

// LibIconBtnDirective is auto-applied via LibBtnDirective's hostDirectives,
// so we test it through a `mat-icon-button libBtn` host.

describe('LibIconBtnDirective', () => {
    let warnSpy: ReturnType<typeof vi.spyOn>;
    let errorSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
        warnSpy.mockRestore();
        errorSpy.mockRestore();
    });

    it('warns when an icon-only mat-icon-button has no aria-label and no tooltip', async () => {
        @Component({
            standalone: true,
            imports: [LibBtnDirective, MatButtonModule],
            template: `<button mat-icon-button libBtn>X</button>`,
        })
        class BareIconHost {}

        TestBed.configureTestingModule({ imports: [BareIconHost] });
        const fixture = TestBed.createComponent(BareIconHost);
        fixture.detectChanges();
        // afterNextRender is async — flush microtasks.
        await fixture.whenStable();
        await Promise.resolve();

        const calls = warnSpy.mock.calls.flat().join(' ');
        expect(calls).toContain('[lib-icon-btn]');
    });

    it('does NOT warn when the icon-button has an aria-label', async () => {
        @Component({
            standalone: true,
            imports: [LibBtnDirective, MatButtonModule],
            template: `<button mat-icon-button libBtn aria-label="Delete">X</button>`,
        })
        class LabelledIconHost {}

        TestBed.configureTestingModule({ imports: [LabelledIconHost] });
        const fixture = TestBed.createComponent(LabelledIconHost);
        fixture.detectChanges();
        await fixture.whenStable();
        await Promise.resolve();

        const iconBtnWarnings = warnSpy.mock.calls
            .flat()
            .filter((arg: unknown) => typeof arg === 'string' && arg.includes('[lib-icon-btn]'));
        expect(iconBtnWarnings).toHaveLength(0);
    });

    it('adapts MatTooltip aria-describedby into aria-labelledby', async () => {
        @Component({
            standalone: true,
            imports: [LibBtnDirective, MatButtonModule, MatTooltipModule],
            template: `<button mat-icon-button libBtn matTooltip="Tip">X</button>`,
        })
        class TooltipHost {}

        TestBed.configureTestingModule({ imports: [TooltipHost] });
        const fixture = TestBed.createComponent(TooltipHost);
        fixture.detectChanges();
        await fixture.whenStable();

        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
        // MatTooltip itself sets aria-describedby via cdk's AriaDescriber; trigger another
        // mutation here in case the original event already drained the observer's queue.
        const existing = button.getAttribute('aria-describedby');
        if (!existing?.includes('cdk-describedby-message')) {
            button.setAttribute('aria-describedby', 'cdk-describedby-message-test');
        }
        // Wait for MutationObserver microtask
        await new Promise(resolve => setTimeout(resolve, 0));

        const labelledBy = button.getAttribute('aria-labelledby');
        expect(labelledBy).toBeTruthy();
        expect(labelledBy).toMatch(/^cdk-describedby-message/);
    });
});
