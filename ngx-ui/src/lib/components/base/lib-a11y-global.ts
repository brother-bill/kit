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
 * ## Why there's no global icon directive here
 *
 * An earlier iteration added a global-selector directive to default-hide
 * decorative icons via `aria-hidden="true"`. That's unnecessary now:
 * **`LibIconComponent` sets `aria-hidden="true"` on its own host unless the
 * author passes an `ariaLabel`** (see `lib-icon/lib-icon.component.ts`).
 * Decorative behavior is the component default; meaningful icons opt in with
 * an `ariaLabel`, which exposes a labeled `role="img"`.
 *
 * Runtime dev validation of icon-button accessible-name wiring is already
 * provided by `iconButtonRule` (see `libs/kit/ngx-ui/src/lib/a11y/`), registered
 * via `provideLibUi({ a11y: { customRules: [iconButtonRule, ...] } })`.
 * That's the right place to add further icon-related checks — as
 * `ValidationRule` entries, not as directives.
 */
export const LIB_A11Y_GLOBAL_DIRECTIVES = [LibExternalLinkDirective] as const;

// The compiler imports each directive of the array from the module the array
// was imported from, so a deep-path consumer
// (`@singularity/ngx-ui/components/base/lib-a11y-global`, kept out of the
// barrel to keep an app's initial chunk small) needs them exported here too.
export { LibExternalLinkDirective };
