import { DestroyRef, inject } from '@angular/core';
import { injectOptionalTranslate } from './optional-translate';

/**
 * English text for the accessible names ngx-ui writes itself (audit LIB-29).
 *
 * Library components name their controls with `a11y.*` keys, resolved by the
 * host app's ngx-translate when it has the key. An app without ngx-translate,
 * or one whose catalogue lacks the key, gets this English text instead of the
 * raw key: a screen reader must never announce `a11y.go_to_today`.
 *
 * An app translates a name by adding the key to its catalogue (tt-budget:
 * `public/i18n/<lang>.json`). `{{param}}` placeholders interpolate as in
 * ngx-translate.
 */
export const LIB_DEFAULT_STRINGS: Readonly<Partial<Record<string, string>>> = {
    // Shared with lib-date-paginator, whose arrows and label use the same keys.
    'a11y.previous_month': 'Previous month',
    'a11y.next_month': 'Next month',
    'a11y.select_month': 'Select month',
    'a11y.previous_week': 'Previous week',
    'a11y.next_week': 'Next week',
    'a11y.select_week': 'Select week',
    'a11y.previous_period': 'Previous period',
    'a11y.next_period': 'Next period',
    'a11y.select_period': 'Select date range',
    'a11y.previous_year': 'Previous year',
    'a11y.next_year': 'Next year',
    'a11y.previous_years': 'Previous {{count}} years',
    'a11y.next_years': 'Next {{count}} years',
    'a11y.go_to_today': 'Go to today',
    'a11y.change_calendar_view': 'Change view',
    'a11y.choose_date': 'Choose date',
    'a11y.move_panel': 'Move panel',
    'a11y.resize_panel': 'Resize panel',
    'a11y.cancel': 'Cancel',
    'a11y.confirm': 'Confirm',
    // lib-grid-table-header's sort and filter buttons. aria-sort on the th
    // carries the state too; the name adds what the next press does.
    'a11y.sort_by': 'Sort by {{column}}',
    'a11y.sorted_ascending': '{{column}}, sorted ascending. Click to sort descending',
    'a11y.sorted_descending': '{{column}}, sorted descending. Click to remove sort',
    'a11y.filter_by': 'Filter by {{column}}',
};

const PLACEHOLDER = /{{\s*([\w.]+)\s*}}/g;

function interpolate(text: string, params?: Record<string, unknown>): string {
    if (!params) return text;
    return text.replace(PLACEHOLDER, (match, name: string) =>
        name in params ? String(params[name]) : match,
    );
}

/**
 * Resolve `key` the way every ngx-ui name is resolved: the app's translation
 * when it has one, else the lib's English default, else the key itself (a
 * consumer's plain label, passed through unchanged).
 */
export function resolveLibText(
    translate: { instant(key: string, params?: Record<string, unknown>): unknown } | null,
    key: string,
    params?: Record<string, unknown>,
): string {
    if (translate) {
        const translated = translate.instant(key, params);
        if (typeof translated === 'string' && translated !== key) return translated;
    }
    const fallback = LIB_DEFAULT_STRINGS[key];
    return fallback === undefined ? key : interpolate(fallback, params);
}

/**
 * For code that names an element imperatively (a directive building its own
 * DOM): `text(key)` resolves now, and `onChange(fn)` re-runs `fn` when the
 * app's language or translations change, until the injector is destroyed.
 * Call in an injection context.
 */
export function injectLibText(): {
    text: (key: string, params?: Record<string, unknown>) => string;
    onChange: (fn: () => void) => void;
} {
    const translate = injectOptionalTranslate();
    const destroyRef = inject(DestroyRef);
    return {
        text: (key, params) => resolveLibText(translate, key, params),
        onChange: fn => {
            if (!translate) return;
            const subs = [
                translate.onTranslationChange.subscribe(fn),
                translate.onLangChange.subscribe(fn),
                translate.onDefaultLangChange.subscribe(fn),
            ];
            destroyRef.onDestroy(() => subs.forEach(s => s.unsubscribe()));
        },
    };
}
