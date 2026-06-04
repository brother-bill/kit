import {
    Directive,
    ElementRef,
    booleanAttribute,
    effect,
    inject,
    input,
} from '@angular/core';

/**
 * Overlay count/dot badge — replaces Material's `matBadge`. Renders a positioned
 * `<span class="lib-badge">` inside the host (host gets `position: relative`).
 * `--ui-*` themed. Mirrors the `matBadge*` input names.
 *
 * @example
 * ```html
 * <button [libBadge]="count()" libBadgeColor="warn" libBadgeSize="small"
 *         [libBadgeHidden]="count() === 0">…</button>
 * ```
 */
@Directive({
    selector: '[libBadge]',
    standalone: true,
    host: { class: 'lib-badge-host' },
})
export class LibBadgeDirective {
    private readonly host = inject(ElementRef<HTMLElement>);

    /** Badge content (number or short string). */
    readonly content = input<string | number | null | undefined>(undefined, { alias: 'libBadge' });
    /** Colour variant. */
    readonly color = input<'primary' | 'warn' | 'accent'>('primary', { alias: 'libBadgeColor' });
    /** Size variant. */
    readonly size = input<'small' | 'medium' | 'large'>('medium', { alias: 'libBadgeSize' });
    /** Hide the badge without removing the host. */
    readonly hidden = input(false, { transform: booleanAttribute, alias: 'libBadgeHidden' });
    /** Accessible description appended to the host's label. */
    readonly description = input<string>('', { alias: 'libBadgeDescription' });

    private badgeEl: HTMLElement | null = null;

    constructor() {
        effect(() => {
            const content = this.content();
            const text = content == null ? '' : String(content);
            const hide = this.hidden() || text === '';

            if (hide) {
                this.badgeEl?.remove();
                this.badgeEl = null;
                return;
            }

            if (!this.badgeEl) {
                const el = document.createElement('span');
                el.setAttribute('aria-hidden', 'true');
                this.host.nativeElement.appendChild(el);
                this.badgeEl = el;
            }
            this.badgeEl.className = `lib-badge lib-badge--${this.color()} lib-badge--${this.size()}`;
            this.badgeEl.textContent = text;
            const desc = this.description();
            if (desc) {
                this.badgeEl.setAttribute('aria-hidden', 'false');
                this.badgeEl.setAttribute('aria-label', desc);
            }
        });
    }
}
