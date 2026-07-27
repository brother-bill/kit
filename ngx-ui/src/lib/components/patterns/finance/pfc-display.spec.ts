import { describe, it, expect } from 'vitest';
import {
    PFC_PRIMARY_DISPLAY,
    formatPfcLabel,
    pfcPrimaryDisplay,
} from './pfc-display';

describe('pfc-display', () => {
    it('covers all 16 Plaid primaries with unique tokens', () => {
        expect(PFC_PRIMARY_DISPLAY).toHaveLength(16);
        const tokens = new Set(PFC_PRIMARY_DISPLAY.map(d => d.primary));
        expect(tokens.size).toBe(16);
    });

    it('resolves a primary token directly', () => {
        const d = pfcPrimaryDisplay('FOOD_AND_DRINK');
        expect(d?.label).toBe('Food and Drink');
        expect(d?.icon).toBe('restaurant');
        expect(d?.tone).toBe('primary');
    });

    it('resolves a detailed token to its parent primary', () => {
        expect(pfcPrimaryDisplay('FOOD_AND_DRINK_COFFEE')?.primary).toBe('FOOD_AND_DRINK');
        expect(pfcPrimaryDisplay('TRANSFER_IN_DEPOSIT')?.primary).toBe('TRANSFER_IN');
        expect(pfcPrimaryDisplay('TRANSFER_OUT_SAVINGS')?.primary).toBe('TRANSFER_OUT');
        expect(pfcPrimaryDisplay('GENERAL_MERCHANDISE_ONLINE_MARKETPLACES')?.primary).toBe(
            'GENERAL_MERCHANDISE',
        );
    });

    it('does not confuse primaries sharing a word prefix', () => {
        // GENERAL_SERVICES vs GENERAL_MERCHANDISE — underscore-guarded prefix
        expect(pfcPrimaryDisplay('GENERAL_SERVICES_EDUCATION')?.primary).toBe('GENERAL_SERVICES');
        // A bare "GENERAL" token matches neither
        expect(pfcPrimaryDisplay('GENERAL')).toBeNull();
    });

    it('returns null for unknown, custom, and empty tokens', () => {
        expect(pfcPrimaryDisplay('MY_CUSTOM_CATEGORY')).toBeNull();
        expect(pfcPrimaryDisplay('')).toBeNull();
        expect(pfcPrimaryDisplay(null)).toBeNull();
        expect(pfcPrimaryDisplay(undefined)).toBeNull();
    });

    it('title-cases unknown tokens via formatPfcLabel', () => {
        expect(formatPfcLabel('MY_CUSTOM_THING')).toBe('My Custom Thing');
        expect(formatPfcLabel('SOLO')).toBe('Solo');
    });
});
