#!/usr/bin/env node
/**
 * Pack the real sky into two small binaries.
 *
 *   node apps/tt-marketing/scripts/build-sky-data.mjs
 *
 * Downloads the HYG star database and d3-celestial's constellation figures,
 * filters to the naked-eye sky, and writes `public/sky/{stars,constellations}.bin`.
 * The output is committed; this script exists to regenerate it, not to run at
 * build time.
 *
 * WHY REAL DATA. The procedural star field this replaces drew plausible points
 * at plausible densities and read as noise, because that is what it was. Nothing
 * in it was anything. Real positions cost less than the shader that faked them
 * and buy the one thing faking cannot: the sky is RECOGNISABLE. Orion is where
 * Orion is, the Pleiades cluster because they are a cluster, the Milky Way runs
 * where the galaxy runs. That is the whole difference between "detailed" and
 * "a lot of dots".
 *
 * WHY SO SMALL. Magnitude 6.5 is the naked-eye limit from a dark site — 8,921
 * stars, the entire visible sky. Eight bytes each is 70 kB raw and about 45 kB
 * over the wire. A single hero photograph costs more.
 *
 * SOURCES AND LICENCES
 *   HYG database — astronexus/HYG-Database, CC BY-SA 4.0. Compiled from
 *     Hipparcos, Yale Bright Star and Gliese.
 *   Constellation figures — ofrohn/d3-celestial, BSD-3-Clause.
 * Both are attributed in `public/sky/ATTRIBUTION.md`, which ships with the
 * data rather than living only here.
 */

import { createWriteStream } from 'node:fs';
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { createGunzip } from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(HERE, '..', 'public', 'sky');
const TMP = join(HERE, '..', '.sky-tmp');

const HYG_URL =
    'https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v40.csv.gz';
const LINES_URL =
    'https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/constellations.lines.json';

/** The naked-eye limit from a dark site. Above this you are packing stars
 *  nobody can see to look at a screen that is not dark anyway. */
const MAG_LIMIT = 6.5;

async function download(url, dest, gunzip = false) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status} ${res.statusText} — ${url}`);
    const body = Readable.fromWeb(res.body);
    await pipeline(...(gunzip ? [body, createGunzip()] : [body]), createWriteStream(dest));
}

/**
 * RA is a full turn, so it packs unsigned; declination is half a turn either
 * side, so it packs signed. Both land at about 20 arcseconds of resolution,
 * which is two orders of magnitude finer than one screen pixel at any zoom
 * this hero offers.
 */
const packRa = deg => Math.round((((deg % 360) + 360) % 360) * (65535 / 360));
const packDec = deg => Math.round(Math.max(-90, Math.min(90, deg)) * (32767 / 90));

async function buildStars() {
    const csv = await readFile(join(TMP, 'hyg.csv'), 'utf8');
    const lines = csv.split('\n');
    const head = lines[0].split(',').map(h => h.replace(/"/g, ''));
    const iRa = head.indexOf('ra');
    const iDec = head.indexOf('dec');
    const iMag = head.indexOf('mag');
    const iCi = head.indexOf('ci');
    const iProper = head.indexOf('proper');

    const rows = [];
    for (let i = 1; i < lines.length; i++) {
        const line = lines[i];
        if (!line) continue;
        const f = line.split(',');
        const mag = Number.parseFloat(f[iMag]);
        if (!Number.isFinite(mag) || mag > MAG_LIMIT) continue;
        const ra = Number.parseFloat(f[iRa]);
        const dec = Number.parseFloat(f[iDec]);
        if (!Number.isFinite(ra) || !Number.isFinite(dec)) continue;
        // Sol is in the catalogue at RA 0, Dec 0 with magnitude -26. It is not
        // a star in the night sky from here; it is the reason there isn't one.
        if ((f[iProper] || '').replace(/"/g, '') === 'Sol') continue;

        // B-V colour index. Missing for a few hundred faint entries — 0.6 is
        // roughly solar and disappears into the field.
        const ci = Number.parseFloat(f[iCi]);
        rows.push({ ra, dec, mag, ci: Number.isFinite(ci) ? ci : 0.6 });
    }

    // Brightest first. The renderer draws in order, so the few stars that
    // actually carry the sky are the ones that survive any early-out.
    rows.sort((a, b) => a.mag - b.mag);

    const buf = Buffer.alloc(8 + rows.length * 8);
    buf.writeUInt32LE(0x53544152, 0); // 'STAR'
    buf.writeUInt32LE(rows.length, 4);

    rows.forEach((s, i) => {
        const o = 8 + i * 8;
        buf.writeUInt16LE(packRa(s.ra * 15), o); // catalogue RA is in HOURS
        buf.writeInt16LE(packDec(s.dec), o + 2);
        buf.writeInt16LE(Math.round(s.mag * 100), o + 4);
        // B-V spans about -0.4 (blue supergiant) to 2.0 (carbon star); x50
        // keeps that inside a signed byte with room to spare.
        buf.writeInt8(Math.max(-128, Math.min(127, Math.round(s.ci * 50))), o + 6);
        buf.writeUInt8(0, o + 7); // reserved — keeps the stride a power of two
    });

    await writeFile(join(OUT_DIR, 'stars.bin'), buf);
    return { count: rows.length, bytes: buf.length, faintest: rows.at(-1).mag };
}

async function buildConstellations() {
    const geo = JSON.parse(await readFile(join(TMP, 'lines.json'), 'utf8'));

    // Each polyline carries its constellation's three-letter IAU abbreviation
    // (d3-celestial's feature id), so the renderer can say which figure the
    // pointer is over. Names live in the app (constellation-names.ts) — 88
    // strings do not need to travel in a binary.
    const polylines = [];
    for (const feature of geo.features) {
        const abbr = String(feature.id ?? '').padEnd(3, ' ').slice(0, 3);
        for (const line of feature.geometry.coordinates) {
            if (line.length >= 2) polylines.push({ abbr, line });
        }
    }

    const points = polylines.reduce((n, p) => n + p.line.length, 0);
    const buf = Buffer.alloc(8 + polylines.length * 5 + points * 4);
    buf.writeUInt32LE(0x324e4f43, 0); // 'CON2'
    buf.writeUInt32LE(polylines.length, 4);

    let o = 8;
    for (const { abbr, line } of polylines) {
        buf.write(abbr, o, 3, 'latin1');
        o += 3;
        buf.writeUInt16LE(line.length, o);
        o += 2;
        for (const [ra, dec] of line) {
            // GeoJSON longitude is -180..180 here; RA wants 0..360.
            buf.writeUInt16LE(packRa(ra), o);
            buf.writeInt16LE(packDec(dec), o + 2);
            o += 4;
        }
    }

    await writeFile(join(OUT_DIR, 'constellations.bin'), buf);
    return { figures: geo.features.length, polylines: polylines.length, points, bytes: buf.length };
}

const ATTRIBUTION = `# Sky data

Generated by \`scripts/build-sky-data.mjs\` (stars, constellations) and
\`scripts/build-city-data.mjs\` (the city). Do not hand-edit — regenerate.

## stars.bin

The HYG database (astronexus/HYG-Database), filtered to magnitude ${MAG_LIMIT}
— the naked-eye limit from a dark site. Compiled from the Hipparcos catalogue,
the Yale Bright Star Catalogue and the Gliese catalogue of nearby stars.

Licence: **CC BY-SA 4.0**, David Nash / astronexus.

Format: \`'STAR'\` magic, uint32 count, then 8 bytes per star, brightest first —
RA uint16 (0..2pi), declination int16 (-pi/2..pi/2), magnitude int16 (x100),
B-V colour index int8 (x50), one reserved byte.

## constellations.bin

Constellation figures from d3-celestial (ofrohn/d3-celestial).

Licence: **BSD-3-Clause**, Copyright (c) 2015 Olaf Frohn.

Format: \`'CON2'\` magic, uint32 polyline count, then per polyline the
constellation's three-letter IAU abbreviation (3 bytes, ASCII), a uint16
point count, and that many RA/declination pairs packed as above.
`;

async function main() {
    await mkdir(OUT_DIR, { recursive: true });
    await mkdir(TMP, { recursive: true });

    process.stdout.write('fetching HYG… ');
    await download(HYG_URL, join(TMP, 'hyg.csv'), true);
    process.stdout.write('ok\nfetching constellation figures… ');
    await download(LINES_URL, join(TMP, 'lines.json'));
    process.stdout.write('ok\n');

    const stars = await buildStars();
    const cons = await buildConstellations();
    // The city script owns the sections from '## city.bin' down; keep them.
    let attribution = ATTRIBUTION;
    try {
        const existing = await readFile(join(OUT_DIR, 'ATTRIBUTION.md'), 'utf8');
        const i = existing.indexOf('## city.bin');
        if (i >= 0) attribution = attribution.trimEnd() + '\n\n' + existing.slice(i);
    } catch {
        /* first run */
    }
    await writeFile(join(OUT_DIR, 'ATTRIBUTION.md'), attribution);

    await rm(TMP, { recursive: true, force: true });

    const kb = n => `${(n / 1024).toFixed(1)} kB`;
    console.log(`\nstars.bin           ${stars.count} stars to mag ${stars.faintest}  ${kb(stars.bytes)}`);
    console.log(`constellations.bin  ${cons.polylines} polylines, ${cons.points} points  ${kb(cons.bytes)}`);
    console.log(`total               ${kb(stars.bytes + cons.bytes)}`);
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
