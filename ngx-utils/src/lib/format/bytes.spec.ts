import { describe, expect, it } from 'vitest';
import { formatBytes } from './bytes';

describe('formatBytes', () => {
    it('counts in decimal units by default, to one decimal at most', () => {
        expect(formatBytes(0)).toBe('0 bytes');
        expect(formatBytes(900)).toBe('900 bytes');
        expect(formatBytes(512_000)).toBe('512 KB');
        expect(formatBytes(48_300_000)).toBe('48.3 MB');
        expect(formatBytes(2_500_000_000)).toBe('2.5 GB');
        expect(formatBytes(3_000_000_000_000)).toBe('3 TB');
    });

    it('counts in binary units when asked, as pg_size_pretty does', () => {
        expect(formatBytes(512, { base: 1024 })).toBe('512 B');
        expect(formatBytes(1536, { base: 1024 })).toBe('1.5 KiB');
        expect(formatBytes(474_000_000, { base: 1024 })).toBe('452 MiB');
        expect(formatBytes(1024 ** 4, { base: 1024 })).toBe('1 TiB');
    });

    it('picks the unit on the number it shows, so it never prints a full unit below the next', () => {
        expect(formatBytes(999_960)).toBe('1 MB');
        expect(formatBytes(999_940)).toBe('999.9 KB');
        expect(formatBytes(1024 * 1024 - 20, { base: 1024 })).toBe('1 MiB');
    });

    it('stops at the largest unit it has', () => {
        expect(formatBytes(5_000 * 1000 ** 4)).toBe('5,000 TB');
    });

    it('formats the number in the locale it is given', () => {
        expect(formatBytes(48_300_000, { locale: 'de' })).toBe('48,3 MB');
    });
});
