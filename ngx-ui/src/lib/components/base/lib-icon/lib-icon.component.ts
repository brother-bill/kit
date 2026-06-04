import {
    ChangeDetectionStrategy,
    Component,
    ViewEncapsulation,
    computed,
    inject,
    input,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { ICON_SPRITE, type LibIconName } from './icon-sprite.generated';

/** Ensures the icon sprite is present in the document exactly once. */
let spriteInjected = false;
function ensureSprite(doc: Document): void {
    if (spriteInjected || doc.getElementById('lib-icon-sprite-host')) {
        spriteInjected = true;
        return;
    }
    const holder = doc.createElement('div');
    holder.id = 'lib-icon-sprite-host';
    holder.setAttribute('aria-hidden', 'true');
    holder.style.display = 'none';
    holder.innerHTML = ICON_SPRITE;
    doc.body.appendChild(holder);
    spriteInjected = true;
}

/**
 * Framework-neutral icon, rendered from an inline SVG sprite of classic Material
 * Icons (see `icon-sprite.generated.ts`). No Angular Material / icon-font
 * dependency. Inherits colour from `currentColor` and sizes via `font-size`
 * (1em), so it drops in wherever `mat-icon` was.
 *
 * Decorative by default (`aria-hidden`), matching `mat-icon`. Provide
 * `ariaLabel` to expose it as a labelled `img` to assistive tech.
 *
 * @example
 * ```html
 * <lib-icon name="delete" />
 * <lib-icon [name]="item.icon" class="cell-icon" />
 * <lib-icon name="error" ariaLabel="Error" />
 * ```
 */
@Component({
    selector: 'lib-icon',
    standalone: true,
    exportAs: 'libIcon',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <svg class="lib-icon__svg" viewBox="0 0 24 24" focusable="false" aria-hidden="true">
            <use [attr.href]="href()" />
        </svg>
    `,
    styles: `
        lib-icon {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 1em;
            height: 1em;
            font-size: 24px;
            line-height: 1;
            vertical-align: middle;
            flex-shrink: 0;
        }

        .lib-icon__svg {
            width: 1em;
            height: 1em;
            fill: currentColor;
        }
    `,
    host: {
        '[attr.role]': "ariaLabel() ? 'img' : null",
        '[attr.aria-label]': 'ariaLabel() || null',
        '[attr.aria-hidden]': "ariaLabel() ? null : 'true'",
        '[attr.data-icon]': 'name()',
    },
})
export class LibIconComponent {
    /** Icon name. Accepts any baked-in {@link LibIconName}; unknown names render nothing. */
    name = input<LibIconName | string>('');

    /**
     * When set, the icon is exposed to assistive tech as a labelled image.
     * Leave empty for decorative icons (the default), which are `aria-hidden`.
     */
    ariaLabel = input<string>('');

    protected readonly href = computed(() => (this.name() ? `#mi-${this.name()}` : null));

    constructor() {
        ensureSprite(inject(DOCUMENT));
    }
}
