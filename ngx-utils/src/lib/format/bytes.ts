/**
 * "512 KB", "48.3 MB", "1.5 KiB": a byte count in the largest unit that keeps
 * the number at or above one, to one decimal at most.
 *
 * Two bases, because the two audiences count differently: decimal (the
 * default) is how a download size reads to a player and how operating systems
 * report files; binary is how PostgreSQL's `pg_size_pretty` and Kubernetes
 * count, so an admin page that sits beside them must agree with them.
 *
 * Framework-free. Formatters are built per locale on first use and cached.
 */

export interface BytesOptions {
    /** `1000` for KB/MB/GB (the default), `1024` for KiB/MiB/GiB. */
    readonly base?: 1000 | 1024;
    /** A BCP 47 locale for the number. Defaults to `'en'`. */
    readonly locale?: string;
}

const UNITS: Record<1000 | 1024, readonly string[]> = {
    1000: ['bytes', 'KB', 'MB', 'GB', 'TB'],
    1024: ['B', 'KiB', 'MiB', 'GiB', 'TiB'],
};

const formatters = new Map<string, Intl.NumberFormat>();

function formatter(locale: string): Intl.NumberFormat {
    let f = formatters.get(locale);
    if (!f) {
        f = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
        formatters.set(locale, f);
    }
    return f;
}

/** To the one decimal the formatter prints, so the unit is chosen on what is shown. */
function shown(value: number): number {
    return Math.round(value * 10) / 10;
}

/** 512_000 → "512 KB"; 1536 with `{ base: 1024 }` → "1.5 KiB". */
export function formatBytes(bytes: number, options: BytesOptions = {}): string {
    const base = options.base ?? 1000;
    const units = UNITS[base];
    let value = bytes;
    let unit = 0;
    // On the shown value, so 999,960 bytes is "1 MB", never "1,000 KB".
    while (shown(value) >= base && unit < units.length - 1) {
        value /= base;
        unit++;
    }
    return `${formatter(options.locale ?? 'en').format(value)} ${units[unit]}`;
}
