/**
 * Put `text` on the clipboard. Resolves `true` when it is there, `false` when
 * it is not: no Clipboard API (an insecure context, an old browser, SSR), or
 * the browser refused (permission denied, the document not focused).
 *
 * Never rejects, so a caller writes one branch per outcome instead of a
 * `try`/`catch` around an API that can also be missing outright. What to do
 * on `false` is the caller's: select the text so the keyboard's own copy is
 * one keystroke away, or print it for copying by hand.
 *
 * Pass the `Document` you injected (`inject(DOCUMENT)`) so a test or a
 * server render reaches the right window; without one it uses the global
 * `navigator`, if there is one.
 *
 * For a button that copies, prefer {@link LibCopyDirective}: it also keeps
 * the "Copied" state, its timeout and the screen-reader announcement.
 */
export async function copyText(text: string, document?: Document | null): Promise<boolean> {
    const view = document ? document.defaultView : typeof navigator === 'undefined' ? null : { navigator };
    // Typed as always there; it is not in an insecure context or an old browser.
    const clipboard = view?.navigator.clipboard as Clipboard | undefined;
    if (typeof clipboard?.writeText !== 'function') return false;
    try {
        await clipboard.writeText(text);
        return true;
    } catch {
        return false;
    }
}
