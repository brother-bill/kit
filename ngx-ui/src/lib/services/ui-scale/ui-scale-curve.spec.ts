import { describe, expect, it } from 'vitest';
import {
    UI_SCALE_PREFERENCE_MAX,
    UI_SCALE_PREFERENCE_MIN,
    clampUiScalePreference,
    fluidUiScale,
} from './ui-scale-curve';

describe('fluidUiScale', () => {
    // tt-budget's `clamp(100%, 80% + 0.25vw, 118%)` at the three widths its
    // type-scale.spec.ts evaluates, plus the extension past 2560px.
    it.each([
        [320, 1],
        [1280, 1],
        [1440, 1.025],
        [1920, 1.1],
        [2432, 1.18],
        [2560, 1.18],
        [3840, 1.25],
        [5120, 1.25],
    ])('at %ipx CSS width is %f', (width, scale) => {
        expect(fluidUiScale(width)).toBeCloseTo(scale, 6);
    });

    it('is flat at 1 below 1280px, so a laptop is untouched', () => {
        expect(fluidUiScale(0)).toBe(1);
        expect(fluidUiScale(1024)).toBe(1);
        expect(fluidUiScale(1279)).toBe(1);
    });

    it('rises linearly from 1.18 at 2560px to 1.25 at 3840px', () => {
        expect(fluidUiScale(3200)).toBeCloseTo(1.215, 6);
    });

    it('never exceeds 1.25 or drops below 1, and treats a non-finite width as 1', () => {
        expect(fluidUiScale(100_000)).toBe(1.25);
        expect(fluidUiScale(-50)).toBe(1);
        expect(fluidUiScale(Number.NaN)).toBe(1);
        expect(fluidUiScale(Number.POSITIVE_INFINITY)).toBe(1);
    });
});

describe('clampUiScalePreference', () => {
    it('passes an in-range preference through', () => {
        expect(clampUiScalePreference(1)).toBe(1);
        expect(clampUiScalePreference(1.25)).toBe(1.25);
        expect(clampUiScalePreference(UI_SCALE_PREFERENCE_MIN)).toBe(UI_SCALE_PREFERENCE_MIN);
        expect(clampUiScalePreference(UI_SCALE_PREFERENCE_MAX)).toBe(UI_SCALE_PREFERENCE_MAX);
    });

    it('clamps to [0.875, 1.5]', () => {
        expect(clampUiScalePreference(0)).toBe(0.875);
        expect(clampUiScalePreference(0.5)).toBe(0.875);
        expect(clampUiScalePreference(3)).toBe(1.5);
        expect(clampUiScalePreference(-1)).toBe(0.875);
    });

    it('gives 1, not a clamped edge, for NaN and garbage', () => {
        expect(clampUiScalePreference(Number.NaN)).toBe(1);
        expect(clampUiScalePreference(Number.POSITIVE_INFINITY)).toBe(1);
        expect(clampUiScalePreference(Number.NEGATIVE_INFINITY)).toBe(1);
        expect(clampUiScalePreference('1.2')).toBe(1);
        expect(clampUiScalePreference(undefined)).toBe(1);
        expect(clampUiScalePreference(null)).toBe(1);
        expect(clampUiScalePreference({ scale: 2 })).toBe(1);
    });
});
