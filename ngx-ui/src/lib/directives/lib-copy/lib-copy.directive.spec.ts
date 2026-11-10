import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    LIB_COPY_DEFAULT_FAILED_MESSAGE,
    LIB_COPY_DEFAULT_MESSAGE,
    LIB_COPY_RESET_MS,
    LibCopyDirective,
} from './lib-copy.directive';

@Component({
    standalone: true,
    imports: [LibCopyDirective],
    template: `
        @if (shown()) {
            <button
                type="button"
                [libCopy]="text()"
                [libCopyMessage]="message()"
                [libCopyFailedMessage]="failedMessage()"
                (copied)="copied.push($event)"
                (copyFailed)="failed.push($event)"
                #copy="libCopy">
                {{ copy.isCopied() ? 'Copied' : 'Copy' }}
            </button>
            <p class="note">{{ copy.message() }}</p>
        }
    `,
})
class HostComponent {
    readonly shown = signal(true);
    readonly text = signal('npx fleet login');
    readonly message = signal(LIB_COPY_DEFAULT_MESSAGE);
    readonly failedMessage = signal(LIB_COPY_DEFAULT_FAILED_MESSAGE);
    readonly directive = viewChild(LibCopyDirective);
    readonly copied: string[] = [];
    readonly failed: string[] = [];
}

const announce = vi.fn(() => Promise.resolve());

function stubClipboard(writeText: ((value: string) => Promise<void>) | undefined): void {
    Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: writeText === undefined ? undefined : { writeText },
    });
}

async function setup() {
    TestBed.configureTestingModule({ providers: [{ provide: LiveAnnouncer, useValue: { announce } }] });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const button = () => root.querySelector('button') as HTMLButtonElement;
    const note = () => (root.querySelector('.note')?.textContent ?? '').trim();
    /** Let the clipboard promise settle, then render. */
    const settle = async () => {
        for (let i = 0; i < 5; i++) await Promise.resolve();
        fixture.detectChanges();
    };
    return { fixture, host: fixture.componentInstance, button, note, settle };
}

describe('LibCopyDirective', () => {
    beforeEach(() => announce.mockClear());

    afterEach(() => {
        Reflect.deleteProperty(navigator, 'clipboard');
        vi.useRealTimers();
        TestBed.resetTestingModule();
    });

    it('copies its text on click, says so politely, and emits copied', async () => {
        const written: string[] = [];
        stubClipboard(value => {
            written.push(value);
            return Promise.resolve();
        });
        const { host, button, note, settle } = await setup();
        button().click();
        await settle();
        expect(written).toEqual(['npx fleet login']);
        expect(announce).toHaveBeenCalledExactlyOnceWith(LIB_COPY_DEFAULT_MESSAGE, 'polite');
        expect(note()).toBe(LIB_COPY_DEFAULT_MESSAGE);
        expect(button().textContent.trim()).toBe('Copied');
        expect(host.directive()?.state()).toBe('copied');
        expect(host.copied).toEqual(['npx fleet login']);
        expect(host.failed).toEqual([]);
    });

    it('holds whenStable() until the clipboard has answered', async () => {
        let finish: () => void = () => undefined;
        stubClipboard(() => new Promise<void>(resolve => (finish = resolve)));
        const { fixture, host, button } = await setup();
        button().click();
        let stable = false;
        void fixture.whenStable().then(() => (stable = true));
        await Promise.resolve();
        await Promise.resolve();
        expect(stable).toBe(false);
        finish();
        await fixture.whenStable();
        expect(host.directive()?.isCopied()).toBe(true);
    });

    it('copies the current text and says the message it is given', async () => {
        const written: string[] = [];
        stubClipboard(value => {
            written.push(value);
            return Promise.resolve();
        });
        const { fixture, host, button, note, settle } = await setup();
        host.text.set('fleet-token-123');
        host.message.set('Token copied.');
        fixture.detectChanges();
        button().click();
        await settle();
        expect(written).toEqual(['fleet-token-123']);
        expect(announce).toHaveBeenCalledWith('Token copied.', 'polite');
        expect(note()).toBe('Token copied.');
    });

    it('returns to idle after the reset time, so copying again is announced again', async () => {
        vi.useFakeTimers();
        stubClipboard(() => Promise.resolve());
        const { fixture, host, button, note, settle } = await setup();
        button().click();
        await settle();
        vi.advanceTimersByTime(LIB_COPY_RESET_MS - 1);
        fixture.detectChanges();
        expect(host.directive()?.isCopied()).toBe(true);
        vi.advanceTimersByTime(1);
        fixture.detectChanges();
        expect(host.directive()?.state()).toBe('idle');
        expect(note()).toBe('');
        expect(button().textContent.trim()).toBe('Copy');

        button().click();
        await settle();
        expect(announce).toHaveBeenCalledTimes(2);
        expect(note()).toBe(LIB_COPY_DEFAULT_MESSAGE);
    });

    it('a second copy restarts the reset time', async () => {
        vi.useFakeTimers();
        stubClipboard(() => Promise.resolve());
        const { host, button, settle } = await setup();
        button().click();
        await settle();
        vi.advanceTimersByTime(LIB_COPY_RESET_MS - 100);
        button().click();
        await settle();
        vi.advanceTimersByTime(200);
        expect(host.directive()?.isCopied()).toBe(true);
        vi.advanceTimersByTime(LIB_COPY_RESET_MS);
        expect(host.directive()?.isCopied()).toBe(false);
    });

    it.each([
        ['refuses', () => Promise.reject(new DOMException('Denied', 'NotAllowedError'))],
        ['is missing', undefined],
    ] as const)('when the clipboard %s, says what to do instead and emits copyFailed', async (_, writeText) => {
        stubClipboard(writeText);
        const { host, button, note, settle } = await setup();
        button().click();
        await settle();
        expect(announce).toHaveBeenCalledExactlyOnceWith(LIB_COPY_DEFAULT_FAILED_MESSAGE, 'polite');
        expect(note()).toBe(LIB_COPY_DEFAULT_FAILED_MESSAGE);
        expect(host.directive()?.isFailed()).toBe(true);
        expect(host.directive()?.isCopied()).toBe(false);
        expect(host.failed).toEqual(['npx fleet login']);
        expect(host.copied).toEqual([]);
    });

    it('keeps a failure until the next copy, which replaces it', async () => {
        vi.useFakeTimers();
        let refuse = true;
        stubClipboard(() => (refuse ? Promise.reject(new Error('NotAllowedError')) : Promise.resolve()));
        const { fixture, host, button, note, settle } = await setup();
        host.failedMessage.set('The command is selected: copy it yourself.');
        fixture.detectChanges();
        button().click();
        await settle();
        vi.advanceTimersByTime(LIB_COPY_RESET_MS * 10);
        fixture.detectChanges();
        expect(note()).toBe('The command is selected: copy it yourself.');

        refuse = false;
        button().click();
        await settle();
        expect(note()).toBe(LIB_COPY_DEFAULT_MESSAGE);
        expect(host.directive()?.state()).toBe('copied');
    });

    it('keeps only the latest of two overlapping copies', async () => {
        const pending: (() => void)[] = [];
        const refusals: ((error: Error) => void)[] = [];
        stubClipboard(
            () =>
                new Promise<void>((resolve, reject) => {
                    pending.push(resolve);
                    refusals.push(reject);
                }),
        );
        const { host, button, note, settle } = await setup();
        button().click();
        button().click();
        pending[1]();
        await settle();
        refusals[0](new Error('NotAllowedError'));
        await settle();
        expect(note()).toBe(LIB_COPY_DEFAULT_MESSAGE);
        expect(announce).toHaveBeenCalledExactlyOnceWith(LIB_COPY_DEFAULT_MESSAGE, 'polite');
        expect(host.failed).toEqual([]);
        expect(host.copied).toEqual(['npx fleet login']);
    });

    it('reset() returns to idle at once', async () => {
        stubClipboard(() => Promise.reject(new Error('NotAllowedError')));
        const { fixture, host, button, note, settle } = await setup();
        button().click();
        await settle();
        host.directive()?.reset();
        fixture.detectChanges();
        expect(host.directive()?.state()).toBe('idle');
        expect(note()).toBe('');
    });

    it('says nothing when its host is gone before the clipboard answers', async () => {
        let finish: () => void = () => undefined;
        stubClipboard(() => new Promise<void>(resolve => (finish = resolve)));
        const { fixture, host, button, settle } = await setup();
        button().click();
        host.shown.set(false);
        fixture.detectChanges();
        finish();
        await settle();
        expect(announce).not.toHaveBeenCalled();
        expect(host.copied).toEqual([]);
    });
});
