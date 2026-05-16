import type { OnDestroy } from '@angular/core';
import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    ViewEncapsulation,
    booleanAttribute,
    computed,
    effect,
    inject,
    input,
    numberAttribute,
    output,
    signal,
} from '@angular/core';
import { LibSoundFxService } from '../../../services/sound-fx/lib-sound-fx.service';

const PUNCTUATION_PAUSE_CHARS = new Set(['.', '!', '?', ',', ';', ':']);

function prefersReducedMotion(): boolean {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Reveals text one character at a time (RPG-style). Click or press Enter/Space
 * to skip ahead. Respects `prefers-reduced-motion` by rendering instantly.
 *
 * Intended for dialog/story scenes — menu descriptions and other static UI
 * should render text normally.
 *
 * The full text is always present in an off-screen `aria-live` region so
 * screen readers announce the complete message rather than character-by-char.
 *
 * @example
 * ```html
 * <lib-game-typed-text [text]="dialogLine()" />
 * ```
 */
@Component({
    selector: 'lib-game-typed-text',
    standalone: true,
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [],
    template: `
        <span
            class="lib-game-typed-text"
            [class.is-typing]="isTyping()"
            [attr.role]="role()"
            (click)="skip()"
            (keydown.enter)="skip()"
            (keydown.space)="skip()"
            [attr.tabindex]="skippable() ? '0' : null">
            <span class="lib-game-typed-text-visible" aria-hidden="true">{{ visible() }}</span>
            @if (showCaret() && isTyping()) {
                <span class="lib-game-typed-text-caret" aria-hidden="true">{{ caret() }}</span>
            }
            <span class="lib-game-typed-text-sr" aria-live="polite">{{ text() }}</span>
        </span>
    `,
    host: { class: 'lib-game-typed-text-host' },
})
export class LibGameTypedTextComponent implements OnDestroy {
    private readonly destroyRef = inject(DestroyRef);
    private readonly sound = inject(LibSoundFxService);

    readonly text = input<string>('');
    readonly charsPerSecond = input(40, { transform: numberAttribute });
    readonly pauseAtPunctuationMs = input(180, { transform: numberAttribute });
    readonly instant = input(false, { transform: booleanAttribute });
    readonly skippable = input(true, { transform: booleanAttribute });
    readonly showCaret = input(true, { transform: booleanAttribute });
    readonly caret = input('▍');
    readonly soundKey = input<string | null>(null);
    readonly role = input<'status' | null>('status');

    readonly visible = signal('');
    readonly isTyping = signal(false);

    readonly done = output<void>();

    private timer: number | null = null;
    private currentRun = 0;

    private readonly reduced = computed(() =>
        this.instant() ? true : prefersReducedMotion(),
    );

    constructor() {
        effect(() => {
            const text = this.text();
            // Reading `reduced()` and `charsPerSecond()` here makes them
            // dependencies of this effect, so changes restart the animation.
            const reduce = this.reduced();
            const cps = Math.max(1, this.charsPerSecond());
            this.cancel();

            if (!text) {
                this.visible.set('');
                this.isTyping.set(false);
                return;
            }

            if (reduce) {
                this.visible.set(text);
                this.isTyping.set(false);
                this.done.emit();
                return;
            }

            this.runTyping(text, cps);
        });

        this.destroyRef.onDestroy(() => this.cancel());
    }

    ngOnDestroy(): void {
        this.cancel();
    }

    /** Reveal the rest of the text immediately. */
    skip(): void {
        if (!this.isTyping()) return;
        this.visible.set(this.text());
        this.isTyping.set(false);
        this.cancel();
        this.done.emit();
    }

    private runTyping(text: string, cps: number): void {
        const baseDelay = 1000 / cps;
        const punctDelay = Math.max(baseDelay, this.pauseAtPunctuationMs());
        const myRun = ++this.currentRun;
        this.visible.set('');
        this.isTyping.set(true);

        let i = 0;
        const step = () => {
            if (myRun !== this.currentRun) return;
            if (i >= text.length) {
                this.isTyping.set(false);
                this.timer = null;
                this.done.emit();
                return;
            }
            const ch = text.charAt(i);
            this.visible.update(v => v + ch);
            i++;

            if (this.soundKey() && i % 2 === 0) {
                this.sound.play(this.soundKey()!, { volume: 0.04 });
            }

            const delay = PUNCTUATION_PAUSE_CHARS.has(ch) ? punctDelay : baseDelay;
            this.timer = window.setTimeout(step, delay);
        };

        step();
    }

    private cancel(): void {
        this.currentRun++;
        if (this.timer != null) {
            clearTimeout(this.timer);
            this.timer = null;
        }
    }
}
