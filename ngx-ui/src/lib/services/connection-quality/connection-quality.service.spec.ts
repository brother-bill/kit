import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    CONNECTION_QUALITY_CONFIG,
    ConnectionQualityService,
} from './connection-quality.service';

describe('ConnectionQualityService', () => {
    beforeEach(() => vi.useFakeTimers());

    afterEach(() => {
        vi.useRealTimers();
        TestBed.resetTestingModule();
    });

    function setup(platform = 'browser') {
        TestBed.configureTestingModule({
            providers: [
                { provide: PLATFORM_ID, useValue: platform },
                {
                    provide: CONNECTION_QUALITY_CONFIG,
                    useValue: { slowAfterMs: 1_000, sampleSize: 4, slowSamples: 2 },
                },
            ],
        });
        return TestBed.inject(ConnectionQualityService);
    }

    it('is slow while a request is still in flight past the threshold, not after it lands', () => {
        const quality = setup();
        const settle = quality.begin('api');

        vi.advanceTimersByTime(999);
        expect(quality.slow()).toBe(false);
        vi.advanceTimersByTime(1);
        expect(quality.slow()).toBe(true);

        // One slow request is a sample, not a pattern.
        settle('ok');
        expect(quality.slow()).toBe(false);
    });

    it('needs two slow or failed operations in the window, and clears after quick ones', () => {
        const quality = setup();

        quality.begin('api')('failed');
        expect(quality.slow()).toBe(false);

        const slowOne = quality.begin('api');
        vi.advanceTimersByTime(1_500);
        slowOne('ok');
        expect(quality.slow()).toBe(true);

        quality.begin('api')('ok');
        quality.begin('api')('ok');
        expect(quality.slow()).toBe(true); // [failed, slow, ok, ok]
        quality.begin('api')('ok');
        expect(quality.slow()).toBe(false); // [slow, ok, ok, ok]
    });

    it('stays slow after a chunk fails until a chunk loads', () => {
        const quality = setup();

        quality.begin('chunk')('failed');
        quality.begin('api')('ok');
        quality.begin('api')('ok');
        quality.begin('api')('ok');
        quality.begin('api')('ok');
        expect(quality.slow()).toBe(true);

        quality.begin('chunk')('ok');
        expect(quality.slow()).toBe(false);
    });

    it('ignores cancelled operations and repeated settles', () => {
        const quality = setup();
        const settle = quality.begin('api');
        vi.advanceTimersByTime(1_000);
        expect(quality.slow()).toBe(true);

        settle('cancelled');
        settle('failed');
        quality.begin('api')('failed');
        expect(quality.slow()).toBe(false);
    });

    it('clears pending timers when destroyed', () => {
        const quality = setup();
        quality.begin('api');
        expect(vi.getTimerCount()).toBe(1);

        TestBed.resetTestingModule();
        expect(vi.getTimerCount()).toBe(0);
    });

    it('does nothing on the server', () => {
        const quality = setup('server');
        quality.begin('api');
        vi.advanceTimersByTime(5_000);
        expect(quality.slow()).toBe(false);
        expect(vi.getTimerCount()).toBe(0);
    });
});
