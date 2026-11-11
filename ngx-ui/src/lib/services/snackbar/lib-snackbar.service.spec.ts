import { LiveAnnouncer } from '@angular/cdk/a11y';
import { OverlayContainer } from '@angular/cdk/overlay';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LibSnackbarService } from './lib-snackbar.service';

/**
 * LIB-24: one snackbar at a time, a countdown that is cleared on dismiss and
 * held while the pointer or focus is on the snackbar (so an Undo stays
 * reachable, WCAG 2.2.1), and the message announced through LiveAnnouncer
 * rather than a live region attached already filled.
 */
describe('LibSnackbarService', () => {
    const announce = vi.fn(() => Promise.resolve());
    let service: LibSnackbarService;
    let container: HTMLElement;

    beforeEach(() => {
        vi.useFakeTimers();
        announce.mockClear();
        TestBed.configureTestingModule({ providers: [{ provide: LiveAnnouncer, useValue: { announce } }] });
        service = TestBed.inject(LibSnackbarService);
        container = TestBed.inject(OverlayContainer).getContainerElement();
    });

    afterEach(() => {
        TestBed.resetTestingModule();
        vi.useRealTimers();
    });

    const snackbars = () => Array.from(container.querySelectorAll<HTMLElement>('lib-snackbar'));
    const only = () => {
        const all = snackbars();
        expect(all).toHaveLength(1);
        return all[0];
    };
    const render = () => TestBed.tick();

    it('shows the message and action, and announces the message politely', () => {
        service.open('Removed “milk”', 'Undo');
        render();

        const el = only();
        expect(el.querySelector('.lib-snackbar__message')?.textContent.trim()).toBe('Removed “milk”');
        expect(el.querySelector('button')?.textContent.trim()).toBe('Undo');
        expect(announce).toHaveBeenCalledExactlyOnceWith('Removed “milk”', 'polite');
    });

    it('is not a live region itself, so the message is not announced twice', () => {
        service.open('Saved');
        render();

        const el = only();
        expect(el.hasAttribute('role')).toBe(false);
        expect(el.hasAttribute('aria-live')).toBe(false);
    });

    it('dismisses the snackbar already showing when another opens', () => {
        const first = service.open('Removed “milk”', 'Undo', { duration: 5000 });
        const firstDismissed = vi.fn();
        first.afterDismissed().subscribe(firstDismissed);
        render();

        service.open('Removed “eggs”', 'Undo', { duration: 5000 });
        render();

        expect(firstDismissed).toHaveBeenCalledOnce();
        expect(only().querySelector('.lib-snackbar__message')?.textContent.trim()).toBe('Removed “eggs”');
        expect(announce).toHaveBeenLastCalledWith('Removed “eggs”', 'polite');
    });

    it("does not let a replaced snackbar's timer dismiss the one that replaced it", () => {
        service.open('First', undefined, { duration: 1000 });
        vi.advanceTimersByTime(900);
        const second = service.open('Second', undefined, { duration: 5000 });
        const secondDismissed = vi.fn();
        second.afterDismissed().subscribe(secondDismissed);

        // Only the second snackbar's countdown is left.
        expect(vi.getTimerCount()).toBe(1);
        vi.advanceTimersByTime(4999);
        expect(secondDismissed).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(secondDismissed).toHaveBeenCalledOnce();
    });

    it('dismisses after the duration, and clears its timer when dismissed early', () => {
        const timed = service.open('Saved', undefined, { duration: 2500 });
        const dismissed = vi.fn();
        timed.afterDismissed().subscribe(dismissed);
        render();

        vi.advanceTimersByTime(2500);
        expect(dismissed).toHaveBeenCalledOnce();
        expect(snackbars()).toHaveLength(0);

        // Drain the framework's own render/dispose timers so only ours is counted.
        vi.runAllTimers();
        const early = service.open('Saved again', undefined, { duration: 2500 });
        expect(vi.getTimerCount()).toBe(1);
        early.dismiss();
        expect(vi.getTimerCount()).toBe(0);
    });

    it('stays until dismissed when no duration is given', () => {
        service.open('A new version is ready', 'Reload');
        render();

        expect(vi.getTimerCount()).toBe(0);
        vi.advanceTimersByTime(60_000);
        expect(snackbars()).toHaveLength(1);
    });

    it('holds the countdown while the pointer is over it, then restarts it in full', () => {
        const ref = service.open('Removed “milk”', 'Undo', { duration: 5000 });
        const dismissed = vi.fn();
        ref.afterDismissed().subscribe(dismissed);
        render();
        const el = only();

        vi.advanceTimersByTime(4000);
        el.dispatchEvent(new MouseEvent('mouseenter'));
        vi.advanceTimersByTime(60_000);
        expect(dismissed).not.toHaveBeenCalled();

        el.dispatchEvent(new MouseEvent('mouseleave'));
        vi.advanceTimersByTime(4999);
        expect(dismissed).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(dismissed).toHaveBeenCalledOnce();
    });

    it('holds the countdown while focus is inside it, so a keyboard user can reach Undo', () => {
        const ref = service.open('Removed “milk”', 'Undo', { duration: 5000 });
        const dismissed = vi.fn();
        const undone = vi.fn();
        ref.afterDismissed().subscribe(dismissed);
        ref.onAction().subscribe(undone);
        render();
        const button = only().querySelector('button') as HTMLButtonElement;

        vi.advanceTimersByTime(4999);
        button.focus();
        expect(button.ownerDocument.activeElement).toBe(button);
        vi.advanceTimersByTime(60_000);
        expect(dismissed).not.toHaveBeenCalled();

        button.click();
        expect(undone).toHaveBeenCalledOnce();
        expect(dismissed).toHaveBeenCalledOnce();
        expect(snackbars()).toHaveLength(0);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('restarts the countdown when focus leaves, unless the pointer is still over it', () => {
        const ref = service.open('Removed “milk”', 'Undo', { duration: 5000 });
        const dismissed = vi.fn();
        ref.afterDismissed().subscribe(dismissed);
        render();
        const el = only();
        const button = el.querySelector('button') as HTMLButtonElement;

        button.focus();
        el.dispatchEvent(new MouseEvent('mouseenter'));
        button.blur();
        vi.advanceTimersByTime(60_000);
        expect(dismissed).not.toHaveBeenCalled();

        el.dispatchEvent(new MouseEvent('mouseleave'));
        vi.advanceTimersByTime(5000);
        expect(dismissed).toHaveBeenCalledOnce();
    });

    it('treats focus moving within the snackbar as staying inside it', () => {
        const ref = service.open('Removed “milk”', 'Undo', { duration: 5000 });
        const dismissed = vi.fn();
        ref.afterDismissed().subscribe(dismissed);
        render();
        const el = only();
        const button = el.querySelector('button') as HTMLButtonElement;

        button.focus();
        button.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: el }));
        vi.advanceTimersByTime(60_000);
        expect(dismissed).not.toHaveBeenCalled();
    });
});
