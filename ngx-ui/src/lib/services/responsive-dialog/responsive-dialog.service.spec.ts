import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Dialog, type DialogConfig } from '@angular/cdk/dialog';
import { Subject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BreakpointService } from '../breakpoint/breakpoint.service';
import { ResponsiveDialogService } from './responsive-dialog.service';

@Component({ selector: 'lib-test-dialog', template: '' })
class TestDialogComponent {}

/**
 * The sizing ResponsiveDialogService hands CDK. The height bound itself is
 * CSS (`dialog-theme()`: `.lib-dialog-panel` is capped at
 * `--lib-dialog-max-height`, the viewport less margins and safe areas), so
 * the service must not put a height of its own on the pane that would
 * override it, and must still pass through one the caller asked for.
 */
describe('ResponsiveDialogService', () => {
    const isPhone = signal(false);
    let open: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        isPhone.set(false);
        open = vi.fn(() => ({ closed: new Subject(), close: vi.fn() }));
        TestBed.configureTestingModule({
            providers: [
                { provide: Dialog, useValue: { open } },
                { provide: BreakpointService, useValue: { isPhone } },
            ],
        });
    });

    function lastConfig(): DialogConfig {
        return open.mock.calls.at(-1)![1] as DialogConfig;
    }

    it('leaves the desktop height bound to the panel class', () => {
        TestBed.inject(ResponsiveDialogService).open(TestDialogComponent, { width: '32rem' });

        const config = lastConfig();
        expect(config.maxHeight).toBeUndefined();
        expect(config.width).toBe('32rem');
        expect(config.maxWidth).toBe('95vw');
        expect(config.panelClass).toEqual(['lib-dialog-panel']);
    });

    it("passes a caller's own maxHeight through to the pane", () => {
        TestBed.inject(ResponsiveDialogService).open(TestDialogComponent, {
            maxHeight: '60dvh',
            panelClass: 'my-dialog',
        });

        const config = lastConfig();
        expect(config.maxHeight).toBe('60dvh');
        expect(config.panelClass).toEqual(['lib-dialog-panel', 'my-dialog']);
    });

    it('goes full-screen on a phone, whatever width the caller asked for', () => {
        isPhone.set(true);
        TestBed.inject(ResponsiveDialogService).open(TestDialogComponent, { width: '32rem' });

        const config = lastConfig();
        expect(config.width).toBe('100vw');
        expect(config.height).toBe('100dvh');
        expect(config.panelClass).toEqual(['lib-dialog-panel', 'mobile-fullscreen-dialog']);
    });
});
