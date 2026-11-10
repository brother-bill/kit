import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyText } from './copy-text';

function stubClipboard(writeText: ((value: string) => Promise<void>) | undefined): void {
    Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: writeText === undefined ? undefined : { writeText },
    });
}

describe('copyText', () => {
    afterEach(() => {
        Reflect.deleteProperty(navigator, 'clipboard');
    });

    it('writes the text and resolves true', async () => {
        const writeText = vi.fn(() => Promise.resolve());
        stubClipboard(writeText);
        await expect(copyText('npx fleet login', document)).resolves.toBe(true);
        expect(writeText).toHaveBeenCalledWith('npx fleet login');
    });

    it('resolves false, never rejects, when the browser refuses', async () => {
        stubClipboard(() => Promise.reject(new DOMException('Denied', 'NotAllowedError')));
        await expect(copyText('secret', document)).resolves.toBe(false);
    });

    it('resolves false when there is no Clipboard API (an insecure context)', async () => {
        stubClipboard(undefined);
        await expect(copyText('secret', document)).resolves.toBe(false);
    });

    it('resolves false when writeText throws instead of rejecting', async () => {
        stubClipboard(() => {
            throw new TypeError('Illegal invocation');
        });
        await expect(copyText('secret', document)).resolves.toBe(false);
    });

    it('resolves false for a document with no window (a server render)', async () => {
        stubClipboard(() => Promise.resolve());
        const detached = document.implementation.createHTMLDocument('');
        expect(detached.defaultView).toBeNull();
        await expect(copyText('secret', detached)).resolves.toBe(false);
    });

    it('uses the global navigator when no document is given', async () => {
        const writeText = vi.fn(() => Promise.resolve());
        stubClipboard(writeText);
        await expect(copyText('code')).resolves.toBe(true);
        expect(writeText).toHaveBeenCalledWith('code');
    });
});
