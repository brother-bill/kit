import { LiveAnnouncer } from '@angular/cdk/a11y';
import { DOCUMENT } from '@angular/common';
import { DestroyRef, Directive, PendingTasks, computed, inject, input, output, signal } from '@angular/core';
import { copyText } from './copy-text';

/** What the last copy did: nothing yet (or its message has cleared), copied, or failed. */
export type LibCopyState = 'idle' | 'copied' | 'failed';

/**
 * How long "Copied" stays before the directive returns to idle, in ms.
 *
 * A fixed reading time, deliberately not a motion token: reduced motion sets
 * every `--ui-motion-duration-*` to 1ms, and a confirmation that vanished
 * after a few milliseconds would fail exactly the people who asked for less
 * motion. It is long enough to read, and it clears so that copying again is
 * a change a screen reader announces again.
 */
export const LIB_COPY_RESET_MS = 6000;

/** Said and shown after a successful copy, unless `libCopyMessage` says otherwise. */
export const LIB_COPY_DEFAULT_MESSAGE = 'Copied to the clipboard.';

/** Said and shown after a failed copy, unless `libCopyFailedMessage` says otherwise. */
export const LIB_COPY_DEFAULT_FAILED_MESSAGE = "Couldn't copy automatically. Select the text and copy it yourself.";

/**
 * A control that copies text to the clipboard, and says what happened.
 *
 * ```html
 * <button libBtn type="button" [libCopy]="command()" #copy="libCopy"
 *         libCopyMessage="Command copied." (copyFailed)="selectCommand()">
 *     {{ copy.isCopied() ? 'Copied' : 'Copy command' }}
 * </button>
 * <p class="note">{{ copy.message() }}</p>
 * ```
 *
 * On click it writes `libCopy` with {@link copyText}, then:
 * - **copied**: `isCopied()` is true and `message()` is `libCopyMessage`, for
 *   {@link LIB_COPY_RESET_MS} (or `libCopyResetMs`); then both return to idle.
 * - **failed** (no Clipboard API, an insecure context, permission denied):
 *   `isFailed()` is true and `message()` is `libCopyFailedMessage` **until the
 *   next copy**, because it tells the user what to do instead and must not
 *   disappear while they do it. Handle `copyFailed` to make that possible,
 *   for example by selecting the text.
 *
 * Either message is announced through the polite live region
 * (`LiveAnnouncer`), so a template that also shows `message()` must not put
 * it in a live region of its own, or it is read twice. A second click while a
 * copy is pending supersedes it: only the latest outcome is kept and
 * announced.
 */
@Directive({
    selector: '[libCopy]',
    exportAs: 'libCopy',
    standalone: true,
    host: { '(click)': 'copy()' },
})
export class LibCopyDirective {
    /** The text to copy. */
    readonly libCopy = input.required<string>();
    /** Announced and shown after a successful copy. */
    readonly libCopyMessage = input<string>(LIB_COPY_DEFAULT_MESSAGE);
    /** Announced and shown after a failed copy; it stays until the next copy. */
    readonly libCopyFailedMessage = input<string>(LIB_COPY_DEFAULT_FAILED_MESSAGE);
    /** How long a success stays, in ms. */
    readonly libCopyResetMs = input<number>(LIB_COPY_RESET_MS);

    /** The text, once it is on the clipboard. */
    readonly copied = output<string>();
    /** The text, when it could not be put on the clipboard. */
    readonly copyFailed = output<string>();

    private readonly document = inject(DOCUMENT);
    private readonly announcer = inject(LiveAnnouncer);
    private readonly pendingTasks = inject(PendingTasks);

    private readonly _state = signal<LibCopyState>('idle');
    private readonly _message = signal('');
    /** What the last copy did; `idle` again once a success has cleared. */
    readonly state = this._state.asReadonly();
    /** The words for {@link state}, empty while idle. Show it; it is already announced. */
    readonly message = this._message.asReadonly();
    /** True for a while after a successful copy. */
    readonly isCopied = computed(() => this._state() === 'copied');
    /** True after a failed copy, until the next one. */
    readonly isFailed = computed(() => this._state() === 'failed');

    private attempt = 0;
    private timer: ReturnType<typeof setTimeout> | null = null;
    private destroyed = false;

    constructor() {
        inject(DestroyRef).onDestroy(() => {
            this.destroyed = true;
            this.clearTimer();
        });
    }

    /** Copy now. The click handler; call it yourself to copy from elsewhere. */
    async copy(): Promise<boolean> {
        const attempt = ++this.attempt;
        // Stopped first, so an earlier success cannot clear this one mid-write.
        this.clearTimer();
        const text = this.libCopy();
        // A pending task, so `whenStable()` (a test, a server render) waits for the answer.
        const done = this.pendingTasks.add();
        const ok = await copyText(text, this.document); // never rejects
        done();
        // Superseded by a later click, or the host went away meanwhile.
        if (attempt !== this.attempt || this.destroyed) return ok;
        const message = ok ? this.libCopyMessage() : this.libCopyFailedMessage();
        this._state.set(ok ? 'copied' : 'failed');
        this._message.set(message);
        void this.announcer.announce(message, 'polite');
        if (ok) {
            this.timer = setTimeout(() => this.reset(), this.libCopyResetMs());
            this.copied.emit(text);
        } else {
            this.copyFailed.emit(text);
        }
        return ok;
    }

    /** Back to idle now: no state, no message. A pending copy is discarded. */
    reset(): void {
        this.attempt++;
        this.clearTimer();
        this._state.set('idle');
        this._message.set('');
    }

    private clearTimer(): void {
        if (this.timer !== null) clearTimeout(this.timer);
        this.timer = null;
    }
}
