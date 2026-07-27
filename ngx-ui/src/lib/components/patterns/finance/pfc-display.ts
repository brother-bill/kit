/**
 * Presentation metadata for Plaid Personal Finance Category (PFC) primaries.
 *
 * The Plaid taxonomy is a two-level hierarchy: 16 PRIMARY categories, each
 * with DETAILED children whose tokens are prefixed by the primary (e.g.
 * `FOOD_AND_DRINK_COFFEE` belongs to `FOOD_AND_DRINK`). This module maps each
 * primary to a human label, a Material Symbols icon (rendered via `lib-icon`),
 * and a color tone drawn from the AA-guaranteed
 * `--ui-<tone>-container` / `--ui-on-<tone>-container` pairs.
 *
 * Pure data + lookup functions — no Angular dependency — so it can be used
 * from components, templates, and plain data-shaping code alike.
 */

/**
 * Color tone for a category chip. Each tone maps to the theme's
 * `--ui-<tone>-container` background with `--ui-on-<tone>-container` text,
 * which are AA-contrast-guaranteed pairs in both light and dark mode.
 */
export type PfcTone =
    | 'primary'
    | 'secondary'
    | 'tertiary'
    | 'success'
    | 'warn'
    | 'info'
    | 'error';

/** Display metadata for one Plaid PFC primary category. */
export interface PfcPrimaryDisplay {
    /** The Plaid PRIMARY token, e.g. `FOOD_AND_DRINK`. */
    primary: string;
    /** Humanized label, e.g. `Food and Drink`. */
    label: string;
    /** Material icon name (must exist in the lib-icon sprite). */
    icon: string;
    /** Container-color tone for chip styling. */
    tone: PfcTone;
}

/** Display metadata for all 16 Plaid PFC primaries. */
export const PFC_PRIMARY_DISPLAY: readonly PfcPrimaryDisplay[] = [
    { primary: 'INCOME', label: 'Income', icon: 'payments', tone: 'success' },
    { primary: 'TRANSFER_IN', label: 'Transfer In', icon: 'call_received', tone: 'success' },
    { primary: 'TRANSFER_OUT', label: 'Transfer Out', icon: 'call_made', tone: 'warn' },
    { primary: 'LOAN_PAYMENTS', label: 'Loan Payments', icon: 'account_balance', tone: 'info' },
    { primary: 'BANK_FEES', label: 'Bank Fees', icon: 'receipt_long', tone: 'warn' },
    { primary: 'ENTERTAINMENT', label: 'Entertainment', icon: 'theaters', tone: 'info' },
    { primary: 'FOOD_AND_DRINK', label: 'Food and Drink', icon: 'restaurant', tone: 'primary' },
    {
        primary: 'GENERAL_MERCHANDISE',
        label: 'General Merchandise',
        icon: 'shopping_bag',
        tone: 'secondary',
    },
    {
        primary: 'HOME_IMPROVEMENT',
        label: 'Home Improvement',
        icon: 'construction',
        tone: 'tertiary',
    },
    { primary: 'MEDICAL', label: 'Medical', icon: 'medical_services', tone: 'error' },
    { primary: 'PERSONAL_CARE', label: 'Personal Care', icon: 'spa', tone: 'primary' },
    { primary: 'GENERAL_SERVICES', label: 'General Services', icon: 'handyman', tone: 'secondary' },
    {
        primary: 'GOVERNMENT_AND_NON_PROFIT',
        label: 'Government and Non-Profit',
        icon: 'gavel',
        tone: 'info',
    },
    {
        primary: 'TRANSPORTATION',
        label: 'Transportation',
        icon: 'directions_car',
        tone: 'secondary',
    },
    { primary: 'TRAVEL', label: 'Travel', icon: 'flight', tone: 'tertiary' },
    {
        primary: 'RENT_AND_UTILITIES',
        label: 'Rent and Utilities',
        icon: 'home_work',
        tone: 'warn',
    },
];

/** Icon used for unknown/custom category tokens. */
export const PFC_FALLBACK_ICON = 'category';

/**
 * Look up display metadata for a category token.
 *
 * Accepts either a PRIMARY token (`FOOD_AND_DRINK`) or a DETAILED token
 * (`FOOD_AND_DRINK_COFFEE`) — the detailed form is resolved by
 * longest-prefix match against the known primaries. Unknown or custom
 * tokens (and null/undefined) return `null`.
 */
export function pfcPrimaryDisplay(
    categoryToken: string | null | undefined,
): PfcPrimaryDisplay | null {
    if (!categoryToken) return null;
    let best: PfcPrimaryDisplay | null = null;
    for (const entry of PFC_PRIMARY_DISPLAY) {
        if (categoryToken === entry.primary || categoryToken.startsWith(entry.primary + '_')) {
            if (!best || entry.primary.length > best.primary.length) {
                best = entry;
            }
        }
    }
    return best;
}

/**
 * Title-case fallback for tokens without curated metadata:
 * `MY_CUSTOM_THING` → `My Custom Thing`.
 */
export function formatPfcLabel(token: string): string {
    return token
        .split('_')
        .filter(word => word.length > 0)
        .map(word => word.charAt(0) + word.slice(1).toLowerCase())
        .join(' ');
}
