import {
    ChangeDetectionStrategy,
    Component,
    ViewEncapsulation,
    computed,
    effect,
    inject,
    input,
    isDevMode,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { ICON_SPRITE, LIB_ICON_NAMES, type LibIconName } from './icon-sprite.generated';

/** Fast membership check for the dev-only unknown-icon warning. */
const KNOWN_ICONS = new Set<string>(LIB_ICON_NAMES);

/**
 * Ensures the icon sprite is present in the document exactly once. The
 * document itself is the source of truth — a module-level flag would
 * outlive the document in tests (fresh jsdom per spec file, shared module
 * cache per worker) and skip the injection.
 */
function ensureSprite(doc: Document): void {
    if (doc.getElementById('lib-icon-sprite-host')) {
        return;
    }
    const holder = doc.createElement('div');
    holder.id = 'lib-icon-sprite-host';
    holder.setAttribute('aria-hidden', 'true');
    holder.style.display = 'none';
    holder.innerHTML = ICON_SPRITE;
    doc.body.appendChild(holder);
}

/**
 * Framework-neutral icon, rendered from an inline SVG sprite of Material
 * Symbols Rounded, wght 400 / opsz 24 (see `icon-sprite.generated.ts`). No
 * icon-font dependency. Inherits color from `currentColor` and sizes via
 * `font-size` (1em).
 *
 * Decorative by default (`aria-hidden`). Provide `ariaLabel` to expose it as
 * a labeled `img` to assistive tech.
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
        <svg class="lib-icon__svg" focusable="false" aria-hidden="true">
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
            /* 24px at the default root — rem so icons keep pace with a fluid
               or user-enlarged root font instead of shrinking relative to the
               text beside them (WCAG 1.4.4). */
            font-size: 1.5rem;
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
     * When set, the icon is exposed to assistive tech as a labeled image.
     * Leave empty for decorative icons (the default), which are `aria-hidden`.
     */
    ariaLabel = input<string>('');

    protected readonly href = computed(() => (this.name() ? `#mi-${this.name()}` : null));

    constructor() {
        ensureSprite(inject(DOCUMENT));

        // Dev-only: surface a name that isn't baked into the sprite (renders an
        // empty box). Add it to icon-names.json and run `gen:icons`.
        if (isDevMode()) {
            effect(() => {
                const n = this.name();
                if (n && !KNOWN_ICONS.has(n)) {
                    console.warn(
                        `[lib-icon] Unknown icon "${n}" — not in the sprite, so it renders nothing. ` +
                            `Add it to libs/kit/ngx-ui/src/lib/components/base/lib-icon/icon-names.json and run \`gen:icons\`.`,
                    );
                }
            });
        }
    }
}
