import { LibExternalLinkDirective } from './lib-external-link/lib-external-link.directive';

/**
 * Global-selector accessibility directives bundled for convenient import.
 * Standalone Angular cannot apply a directive app-wide from a single providers
 * entry, so every component that renders `<a>` should spread this array into
 * its `imports`:
 *
 * ```ts
 * @Component({
 *   imports: [...LIB_A11Y_GLOBAL_DIRECTIVES, ...otherImports],
 * })
 * ```
 *
 * Currently contains:
 * - `LibExternalLinkDirective` — auto-applies `target="_blank"` + `rel` +
 *   "opens in new tab" SR affordance to external `<a>` elements.
 *
 * ## Why there's no `LibMatIconDirective` here
 *
 * An earlier iteration added a global-selector directive on `<mat-icon>` to
 * default-hide decorative icons via `aria-hidden="true"`. That was redundant:
 * **Angular Material's `MatIcon` component already sets `aria-hidden="true"`
 * on every icon host whose author didn't specify the attribute** (see
 * `node_modules/@angular/material/fesm2022/icon.mjs` — constructor). Decorative
 * behavior is the framework default; meaningful icons require explicit
 * `aria-hidden="false"` + `aria-label` from the author.
 *
 * Runtime dev validation of icon-button accessible-name wiring is already
 * provided by `iconButtonRule` (see `libs/ngx-ui/src/lib/a11y/`), registered
 * via `provideLibUi({ a11y: { customRules: [iconButtonRule, ...] } })`.
 * That's the right place to add further icon-related checks — as
 * `ValidationRule` entries, not as directives.
 */
export const LIB_A11Y_GLOBAL_DIRECTIVES = [LibExternalLinkDirective] as const;
