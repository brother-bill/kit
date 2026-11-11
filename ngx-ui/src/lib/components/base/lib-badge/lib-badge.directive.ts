import {
    Directive,
    ElementRef,
    Renderer2,
    booleanAttribute,
    effect,
    inject,
    input,
} from '@angular/core';

/**
 * Overlay count/dot badge. Renders a positioned
 * `<span class="lib-badge">` inside the host (host gets `position: relative`).
 * `--ui-*` themed.
 *
 * The visible count is `aria-hidden`: a bare "3" read after the host's name
 * says nothing. `libBadgeDescription` is what assistive tech hears instead,
 * as visually-hidden text appended to the host (`.lib-sr-only`), so it joins
 * the host's accessible name (a `<button>` is named from its content). An
 * `aria-label` on the role-less badge span would be ignored (audit LIB-29).
 * The description goes when the badge does (hidden, or no content).
 *
 * @example
 * ```html
 * <button [libBadge]="count()" libBadgeColor="warn" libBadgeSize="small"
 *         [libBadgeHidden]="count() === 0"
 *         [libBadgeDescription]="count() + ' unread'">…</button>
 * ```
 */
@Directive({
    selector: '[libBadge]',
    standalone: true,
    host: { class: 'lib-badge-host' },
})
export class LibBadgeDirective {
    private readonly host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
    private readonly renderer = inject(Renderer2);

    /** Badge content (number or short string). */
    readonly content = input<string | number | null | undefined>(undefined, { alias: 'libBadge' });
    /** Color variant. */
    readonly color = input<'primary' | 'warn' | 'accent'>('primary', { alias: 'libBadgeColor' });
    /** Size variant. */
    readonly size = input<'small' | 'medium' | 'large'>('medium', { alias: 'libBadgeSize' });
    /** Hide the badge without removing the host. */
    readonly hidden = input(false, { transform: booleanAttribute, alias: 'libBadgeHidden' });
    /** Accessible description appended to the host's label. */
    readonly description = input<string>('', { alias: 'libBadgeDescription' });

    private badgeEl: HTMLElement | null = null;
    private descriptionEl: HTMLElement | null = null;

    constructor() {
        effect(() => {
            const content = this.content();
            const text = content == null ? '' : String(content);
            const hide = this.hidden() || text === '';

            if (hide) {
                this.removeBadge();
                this.removeDescription();
                return;
            }

            if (!this.badgeEl) {
                this.badgeEl = this.appendSpan();
                this.renderer.setAttribute(this.badgeEl, 'aria-hidden', 'true');
            }
            this.renderer.setAttribute(
                this.badgeEl,
                'class',
                `lib-badge lib-badge--${this.color()} lib-badge--${this.size()}`,
            );
            this.renderer.setProperty(this.badgeEl, 'textContent', text);

            const desc = this.description().trim();
            if (!desc) {
                this.removeDescription();
                return;
            }
            if (!this.descriptionEl) {
                this.descriptionEl = this.appendSpan();
                this.renderer.setAttribute(this.descriptionEl, 'class', 'lib-sr-only');
            }
            // A leading space keeps the description a separate word in the
            // host's computed name ("Inbox 3 unread", not "Inbox3 unread").
            this.renderer.setProperty(this.descriptionEl, 'textContent', ` ${desc}`);
        });
    }

    private appendSpan(): HTMLElement {
        const el = this.renderer.createElement('span') as HTMLElement;
        this.renderer.appendChild(this.host, el);
        return el;
    }

    private removeBadge(): void {
        if (this.badgeEl) this.renderer.removeChild(this.host, this.badgeEl);
        this.badgeEl = null;
    }

    private removeDescription(): void {
        if (this.descriptionEl) this.renderer.removeChild(this.host, this.descriptionEl);
        this.descriptionEl = null;
    }
}
