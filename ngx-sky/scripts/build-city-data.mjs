#!/usr/bin/env node
/**
 * Pack a REAL skyline into one small binary.
 *
 *   node apps/tt-marketing/scripts/build-city-data.mjs
 *
 * Downloads building footprints and heights from OpenStreetMap and writes
 * `public/sky/city.bin`. The output is committed; this script exists to
 * regenerate it, not to run at build time — exactly like `build-sky-data.mjs`.
 *
 * WHY REAL DATA, again. The procedural city this replaces drew plausible boxes
 * at plausible spacings and read as a repeating pattern, because that is what
 * it was. `hash21` picks a width and a height from a tiny vocabulary and stamps
 * a regular grid of windows into the result; no amount of tuning makes that
 * look like a place. It is the same fault the old SVG star field had, and it
 * has the same cure: stop generating, start downloading.
 *
 * A real skyline is irregular because it is real. Nothing has to fake that.
 *
 * WHY MIDTOWN MANHATTAN. Height coverage is the whole game — a footprint with
 * no height is not a building, it is a polygon. Measured across candidates:
 *
 *   Manhattan (midtown)   5104 buildings   91% with height   700 over 50m
 *   Hong Kong (central)   2202             47%               441
 *   Chicago (the Loop)    1460             53%               282
 *   Seattle (downtown)     944             61%                58
 *   Beirut (downtown)     1275              8%                23
 *
 * Beirut was the sentimental choice and it is not usable: 92% of its buildings
 * would have had invented heights, which is the hashed city again wearing real
 * coordinates. Manhattan is also the most recognisable skyline there is, and
 * recognisability is the property that made the star catalogue worth its bytes.
 *
 * SOURCE AND LICENCE
 *   OpenStreetMap contributors, ODbL 1.0. Attribution is REQUIRED and lives in
 *   `public/sky/ATTRIBUTION.md`, which ships with the data.
 */

import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(HERE, '..', 'public', 'sky');

/**
 * Road classes we draw, widest first. The index is what gets packed, and the
 * renderer keys width AND light colour off it — a motorway is not a
 * residential street and lighting them identically is most of why the first
 * version read as one flat colour.
 */
const ROAD_CLASSES = [
    'motorway',
    'trunk',
    'primary',
    'secondary',
    'tertiary',
    'residential',
    'unclassified',
];

/**
 * south, west, north, east.
 *
 * A 6km strip of Manhattan rather than a 2km square of midtown, and the reason
 * is framing rather than ambition. From a viewpoint far enough back to put the
 * skyline in the bottom third, a 2km patch subtends about half the frame width
 * and reads as an ISLAND — you can see both ends of the data and the city stops
 * in mid-air. The horizon has to be wider than the view, or the edge of the
 * download becomes the edge of the world.
 */
const BBOX = '40.735,-74.012,40.790,-73.953';

/** Overridable: the main instance times out under load; mirrors usually answer. */
const ENDPOINT = process.env.OVERPASS_URL ?? 'https://overpass-api.de/api/interpreter';
/**
 * Overpass returns 406 without this. Not optional, and not a nicety — the
 * public instance rejects anonymous clients outright.
 */
const UA = 'tt-marketing-city-data/1.0 (marketing hero skyline; OpenStreetMap ODbL)';

/** Metres per storey when only `building:levels` is tagged. */
const STOREY_M = 3.2;

/**
 * Below this a building is a rooftop detail at skyline distance, not a
 * silhouette, and it costs the same bytes as a tower. 5,104 buildings become
 * about 1,600 that are actually visible.
 */
const MIN_HEIGHT_M = 18;

/**
 * Footprints are decimated to this many vertices. A distant skyline resolves
 * the PLAN of a building barely at all — what carries is the height, the
 * position and the rough footprint size. Ten points keeps every tower's
 * character (setbacks, L-shapes, the odd triangle) at a third of the bytes.
 */
const MAX_VERTS = 10;

function parseHeight(tags) {
    // `height` wins: it is a measurement. `building:levels` is a count, and a
    // count times a guess is still mostly a measurement.
    if (tags.height) {
        const m = parseFloat(String(tags.height).replace(',', '.'));
        if (Number.isFinite(m) && m > 0) return m;
    }
    if (tags['building:levels']) {
        const l = parseFloat(String(tags['building:levels']).replace(',', '.'));
        if (Number.isFinite(l) && l > 0) return l * STOREY_M;
    }
    return 0;
}

/** Uniform decimation, keeping the ring closed and the extremes intact. */
function decimate(ring, max) {
    if (ring.length <= max) return ring;
    const out = [];
    for (let i = 0; i < max; i++) out.push(ring[Math.round((i * (ring.length - 1)) / max)]);
    return out;
}

/** Split a long way so a point count fits in one byte. */
function chunk(points, max) {
    if (points.length <= max) return [points];
    const out = [];
    for (let i = 0; i < points.length - 1; i += max - 1) {
        out.push(points.slice(i, Math.min(i + max, points.length)));
    }
    return out;
}

/**
 * A wider box for the SHORELINE than for the buildings.
 *
 * The camera stands 300m up in midtown and the ground dissolves into haze
 * between 2.4 and 9km out. Water clipped at the building box would end on a
 * straight line a couple of kilometres away, plainly visible as tarmac
 * beginning mid-river. Roughly plus or minus eleven kilometres keeps every
 * shore past the dissolve, and int16 metres reach 32km.
 */
const WATER_BBOX = '40.665,-74.125,40.860,-73.840';

/** Metres. Shore and park outlines are simplified to this tolerance. */
const SIMPLIFY_M = 6;

/** Douglas-Peucker on a polyline of [x, y]. */
function simplify(pts, tol) {
    if (pts.length < 3) return pts;
    const keep = new Uint8Array(pts.length);
    keep[0] = keep[pts.length - 1] = 1;
    const stack = [[0, pts.length - 1]];
    while (stack.length) {
        const [a, b] = stack.pop();
        const [ax, ay] = pts[a];
        const [bx, by] = pts[b];
        const dx = bx - ax;
        const dy = by - ay;
        const len2 = dx * dx + dy * dy || 1;
        let worst = -1;
        let worstD = tol;
        for (let i = a + 1; i < b; i++) {
            const [px, py] = pts[i];
            const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
            const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
            if (d > worstD) {
                worstD = d;
                worst = i;
            }
        }
        if (worst >= 0) {
            keep[worst] = 1;
            stack.push([a, worst], [worst, b]);
        }
    }
    return pts.filter((_, i) => keep[i]);
}

/**
 * Join way geometries into chains by matching endpoints.
 *
 * Coastline is mapped as many short ways laid end to end, and a multipolygon
 * relation's outer ring is likewise several ways. Shared nodes carry identical
 * coordinates, so a coordinate key is as good as a node id here.
 */
function assembleChains(ways) {
    const key = p => `${p.lat},${p.lon}`;
    const chains = ways.map(w => w.slice()).filter(w => w.length >= 2);
    const byStart = new Map();
    const index = () => {
        byStart.clear();
        chains.forEach((c, i) => {
            if (c) byStart.set(key(c[0]), i);
        });
    };
    index();
    let merged = true;
    while (merged) {
        merged = false;
        for (let i = 0; i < chains.length; i++) {
            const c = chains[i];
            if (!c) continue;
            const j = byStart.get(key(c[c.length - 1]));
            if (j !== undefined && j !== i && chains[j]) {
                chains[i] = c.concat(chains[j].slice(1));
                chains[j] = null;
                index();
                merged = true;
                break;
            }
        }
    }
    const closed = [];
    const open = [];
    for (const c of chains) {
        if (!c) continue;
        if (c.length > 3 && key(c[0]) === key(c[c.length - 1])) closed.push(c.slice(0, -1));
        else open.push(c);
    }
    return { closed, open };
}

/** Signed area of a ring of [x, y]; positive is counter-clockwise (y up). */
function ringArea(r) {
    let a = 0;
    for (let i = 0; i < r.length; i++) {
        const [x0, y0] = r[i];
        const [x1, y1] = r[(i + 1) % r.length];
        a += x0 * y1 - x1 * y0;
    }
    return a / 2;
}

/**
 * COASTLINE TO WATER.
 *
 * OpenStreetMap does not map the Hudson or the East River as water polygons.
 * They are coastline: long open lines with land on the LEFT and water on the
 * right, and closed rings for islands. To draw water you build it — clip every
 * chain to a box, then walk the box edge clockwise from each chain's exit to
 * the next chain's entry. Clockwise, because walking a rectangle clockwise
 * keeps its inside on your right, which is where the water is. This is the
 * standard osmcoastline construction in sixty lines.
 *
 * Closed rings that are counter-clockwise are islands (land on the left all
 * the way round) and come back as a separate land layer, drawn over the water.
 */
function coastlineToWater(chains, box) {
    const [minX, minY, maxX, maxY] = box;
    const W = maxX - minX;
    const H = maxY - minY;
    const P = 2 * (W + H);
    const inside = ([x, y]) => x >= minX && x <= maxX && y >= minY && y <= maxY;
    // Clockwise perimeter parameter from the top-left corner.
    const tOf = ([x, y]) => {
        const dTop = Math.abs(y - maxY);
        const dRight = Math.abs(x - maxX);
        const dBottom = Math.abs(y - minY);
        const dLeft = Math.abs(x - minX);
        const m = Math.min(dTop, dRight, dBottom, dLeft);
        if (m === dTop) return x - minX;
        if (m === dRight) return W + (maxY - y);
        if (m === dBottom) return W + H + (maxX - x);
        return 2 * W + H + (y - minY);
    };
    const corners = [
        [0, [minX, maxY]],
        [W, [maxX, maxY]],
        [W + H, [maxX, minY]],
        [2 * W + H, [minX, minY]],
    ];

    // Liang-Barsky: the [t0, t1] of a segment that lies inside the box.
    const clipSeg = (a, b) => {
        let t0 = 0;
        let t1 = 1;
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        for (const [pp, qq] of [[-dx, a[0] - minX], [dx, maxX - a[0]], [-dy, a[1] - minY], [dy, maxY - a[1]]]) {
            if (pp === 0) {
                if (qq < 0) return null;
                continue;
            }
            const r = qq / pp;
            if (pp < 0) {
                if (r > t1) return null;
                if (r > t0) t0 = r;
            } else {
                if (r < t0) return null;
                if (r < t1) t1 = r;
            }
        }
        return [t0, t1];
    };
    const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

    const pieces = [];
    const land = [];
    for (const chain of chains) {
        let pts = chain.pts;
        if (chain.closed) {
            if (pts.every(inside)) {
                if (ringArea(pts) > 0) land.push(pts);
                continue; // a clockwise closed coastline is a lake; ignore
            }
            // Rotate so the ring starts outside, then treat it as open with
            // the closing segment appended.
            const k = pts.findIndex(p => !inside(p));
            if (k < 0) continue;
            pts = pts.slice(k).concat(pts.slice(0, k + 1));
        }
        let cur = null;
        for (let i = 0; i < pts.length - 1; i++) {
            const a = pts[i];
            const b = pts[i + 1];
            const c = clipSeg(a, b);
            if (!c) {
                if (cur) {
                    pieces.push(cur);
                    cur = null;
                }
                continue;
            }
            const [t0, t1] = c;
            const pa = t0 > 0 ? lerp(a, b, t0) : a;
            const pb = t1 < 1 ? lerp(a, b, t1) : b;
            if (!cur) cur = { pts: [pa], entry: tOf(pa) };
            cur.pts.push(pb);
            if (t1 < 1) {
                cur.exit = tOf(pb);
                pieces.push(cur);
                cur = null;
            }
        }
        // A chain that ends inside the box is a data gap; snap it to the edge.
        if (cur) {
            cur.exit = tOf(cur.pts[cur.pts.length - 1]);
            pieces.push(cur);
        }
    }

    const water = [];
    const used = new Set();
    const ahead = (from, to) => (to - from + P) % P;
    for (let s = 0; s < pieces.length; s++) {
        if (used.has(s)) continue;
        const poly = [];
        let cur = s;
        let guard = 0;
        for (;;) {
            used.add(cur);
            poly.push(...pieces[cur].pts);
            const t = pieces[cur].exit;
            // The next entry clockwise along the edge, the start piece included.
            let next = -1;
            let best = Infinity;
            for (let j = 0; j < pieces.length; j++) {
                if (used.has(j) && j !== s) continue;
                const d = ahead(t, pieces[j].entry);
                if (d > 0 && d < best) {
                    best = d;
                    next = j;
                }
            }
            if (next < 0) next = s;
            const span = ahead(t, pieces[next].entry) || P;
            corners
                .map(([tc, xy]) => [ahead(t, tc), xy])
                .filter(([d]) => d > 0 && d < span)
                .sort((u, v) => u[0] - v[0])
                .forEach(([, xy]) => poly.push(xy));
            if (next === s || ++guard > pieces.length) break;
            cur = next;
        }
        if (poly.length >= 3) water.push(poly);
    }
    return { water, land };
}

/**
 * Roads, water, parks and land — the layers that make the ground a PLACE.
 *
 * The first version drew streets as two cosine waves at Manhattan's avenue and
 * cross-street spacing. That is a grid, not a street map: it has no Broadway
 * cutting the diagonal, no Central Park, no rivers, every road identical in
 * width and colour. All of which the operator named on sight.
 *
 * The second version fetched real ways but only CLOSED ones, and the rivers
 * never appeared: the Hudson and East River are coastline, Central Park and
 * the East River channels are multipolygon relations, and neither is a closed
 * way. The bridges crossed tarmac. The operator named that too.
 */
async function fetchGround(lon0, lat0, mPerLon, mPerLat) {
    const classFilter = ROAD_CLASSES.join('|');
    const query = `[out:json][timeout:240];
(
  way["highway"~"^(${classFilter})$"](${BBOX});
  way["natural"="water"](${BBOX});
  relation["natural"="water"](${BBOX});
  way["leisure"="park"](${BBOX});
  relation["leisure"="park"](${BBOX});
  way["natural"="coastline"](${WATER_BBOX});
);out body geom;`;
    process.stdout.write('Querying Overpass for roads, water, parks and coastline ... ');
    const res = await fetch(`${ENDPOINT}?data=${encodeURIComponent(query)}`, {
        headers: { 'User-Agent': UA },
    });
    if (!res.ok) throw new Error(`Overpass ${res.status} ${res.statusText}`);
    const json = await res.json();
    console.log('ok');

    const clamp = v => Math.max(-32768, Math.min(32767, Math.round(v)));
    const project = g => g.map(pt => [clamp((pt.lon - lon0) * mPerLon), clamp((pt.lat - lat0) * mPerLat)]);
    const projectRaw = g => g.map(pt => [(pt.lon - lon0) * mPerLon, (pt.lat - lat0) * mPerLat]);
    const dropClose = ring => {
        const a = ring[0];
        const b = ring[ring.length - 1];
        return a && b && a.lat === b.lat && a.lon === b.lon ? ring.slice(0, -1) : ring;
    };
    const finish = ring => {
        const r = simplify(ring.map(([x, y]) => [clamp(x), clamp(y)]), SIMPLIFY_M);
        return r.length >= 3 ? r : null;
    };

    const roads = [];
    const water = [];
    const parks = [];
    const coastWays = [];
    /** Outer rings of a multipolygon relation, assembled from its member ways. */
    const outerRings = rel =>
        assembleChains((rel.members || []).filter(m => m.type === 'way' && m.role !== 'inner' && m.geometry).map(m => m.geometry)).closed;

    for (const el of json.elements) {
        if (!el.tags) continue;
        if (el.type === 'way' && el.geometry) {
            if (el.tags.highway) {
                const pts = project(el.geometry);
                const cls = ROAD_CLASSES.indexOf(el.tags.highway);
                if (cls < 0 || pts.length < 2) continue;
                for (const part of chunk(pts, 255)) if (part.length >= 2) roads.push({ cls, pts: part });
            } else if (el.tags.natural === 'coastline') {
                coastWays.push(el.geometry);
            } else if (el.tags.natural === 'water') {
                const r = finish(projectRaw(dropClose(el.geometry)));
                if (r) water.push(r);
            } else if (el.tags.leisure === 'park') {
                const r = finish(projectRaw(dropClose(el.geometry)));
                if (r) parks.push(r);
            }
        } else if (el.type === 'relation') {
            const rings = outerRings(el).map(r => finish(projectRaw(r))).filter(Boolean);
            if (el.tags.natural === 'water') water.push(...rings);
            else if (el.tags.leisure === 'park') parks.push(...rings);
        }
    }

    // The shoreline, in raw metres, clipped to the water box and closed.
    const [ws, ww, wn, we] = WATER_BBOX.split(',').map(Number);
    const box = [(ww - lon0) * mPerLon, (ws - lat0) * mPerLat, (we - lon0) * mPerLon, (wn - lat0) * mPerLat];
    const chains = assembleChains(coastWays);
    const coast = coastlineToWater(
        [
            ...chains.closed.map(c => ({ closed: true, pts: projectRaw(c) })),
            ...chains.open.map(c => ({ closed: false, pts: projectRaw(c) })),
        ],
        box,
    );
    const land = [];
    for (const r of coast.water) {
        const f = finish(r);
        if (f) water.push(f);
    }
    for (const r of coast.land) {
        const f = finish(r);
        if (f) land.push(f);
    }
    console.log(`  coastline     ${coastWays.length} ways -> ${chains.open.length} open chains, ${chains.closed.length} islands -> ${coast.water.length} water polygons`);

    return { roads, water, parks, land };
}

async function main() {
    const query = `[out:json][timeout:180];(way["building"](${BBOX}););out body geom;`;
    process.stdout.write(`Querying Overpass for ${BBOX} ... `);
    const res = await fetch(`${ENDPOINT}?data=${encodeURIComponent(query)}`, {
        headers: { 'User-Agent': UA },
    });
    if (!res.ok) throw new Error(`Overpass ${res.status} ${res.statusText}`);
    const json = await res.json();
    console.log('ok');

    const [south, west, north, east] = BBOX.split(',').map(Number);
    const lat0 = (south + north) / 2;
    const lon0 = (west + east) / 2;
    // Equirectangular around the centre. Over a couple of kilometres the error
    // is centimetres, and this is a backdrop.
    const mPerLon = 111320 * Math.cos((lat0 * Math.PI) / 180);
    const mPerLat = 110540;

    const buildings = [];
    let skippedNoHeight = 0;
    let skippedShort = 0;

    for (const el of json.elements) {
        if (el.type !== 'way' || !el.geometry || !el.tags) continue;
        const h = parseHeight(el.tags);
        if (!h) {
            skippedNoHeight++;
            continue;
        }
        if (h < MIN_HEIGHT_M) {
            skippedShort++;
            continue;
        }

        // OSM closes a ring by repeating the first node; drop the duplicate.
        let ring = el.geometry.filter(p => p && Number.isFinite(p.lat) && Number.isFinite(p.lon));
        if (ring.length > 2) {
            const a = ring[0];
            const b = ring[ring.length - 1];
            if (a.lat === b.lat && a.lon === b.lon) ring = ring.slice(0, -1);
        }
        if (ring.length < 3) continue;

        ring = decimate(ring, MAX_VERTS);

        const pts = ring.map(p => [
            Math.round((p.lon - lon0) * mPerLon), // +x east
            Math.round((p.lat - lat0) * mPerLat), // +y north (renderer maps to -z)
        ]);
        // Anything that decimated into a degenerate sliver is not a building.
        const xs = pts.map(p => p[0]);
        const ys = pts.map(p => p[1]);
        if (Math.max(...xs) - Math.min(...xs) < 4 && Math.max(...ys) - Math.min(...ys) < 4) continue;

        buildings.push({ h: Math.min(Math.round(h), 65535), pts });
    }

    // Tallest first. The renderer can then cap the count by simply truncating,
    // and what it drops is always the least visible thing in the frame.
    buildings.sort((a, b) => b.h - a.h);

    /*
     * LAYOUT — little-endian throughout.
     *
     *   u32  count
     *   i32  originLat  (1e6 fixed point, for anyone re-deriving positions)
     *   i32  originLon  (1e6 fixed point)
     *   then, per building:
     *     u16  height in metres
     *     u8   vertex count
     *     u8   padding
     *     i16  x, i16 y   x vertexCount, in metres from the origin
     */
    let bytes = 12;
    for (const b of buildings) bytes += 4 + b.pts.length * 4;

    const buf = new ArrayBuffer(bytes);
    const dv = new DataView(buf);
    let o = 0;
    dv.setUint32(o, buildings.length, true); o += 4;
    dv.setInt32(o, Math.round(lat0 * 1e6), true); o += 4;
    dv.setInt32(o, Math.round(lon0 * 1e6), true); o += 4;
    for (const b of buildings) {
        dv.setUint16(o, b.h, true); o += 2;
        dv.setUint8(o, b.pts.length); o += 1;
        dv.setUint8(o, 0); o += 1;
        for (const [x, y] of b.pts) {
            dv.setInt16(o, Math.max(-32768, Math.min(32767, x)), true); o += 2;
            dv.setInt16(o, Math.max(-32768, Math.min(32767, y)), true); o += 2;
        }
    }

    await mkdir(OUT_DIR, { recursive: true });
    await writeFile(join(OUT_DIR, 'city.bin'), Buffer.from(buf));

    /* ---- the ground layers ---- */
    const ground = await fetchGround(lon0, lat0, mPerLon, mPerLat);

    // 'CGND' v2 header: magic, roads, water, parks, land, originLat, originLon.
    let gb = 4 + 16 + 8;
    for (const r of ground.roads) gb += 4 + r.pts.length * 4;
    for (const w of ground.water) gb += 4 + w.length * 4;
    for (const k of ground.parks) gb += 4 + k.length * 4;
    for (const l of ground.land) gb += 4 + l.length * 4;

    const gbuf = new ArrayBuffer(gb);
    const gv = new DataView(gbuf);
    let p2 = 0;
    const putPoly = pts => {
        gv.setUint16(p2, pts.length, true); p2 += 2;
        gv.setUint16(p2, 0, true); p2 += 2;
        for (const [x, y] of pts) {
            gv.setInt16(p2, x, true); p2 += 2;
            gv.setInt16(p2, y, true); p2 += 2;
        }
    };
    gv.setUint32(p2, 0x444e4743, true); p2 += 4;             // 'CGND'
    gv.setUint32(p2, ground.roads.length, true); p2 += 4;
    gv.setUint32(p2, ground.water.length, true); p2 += 4;
    gv.setUint32(p2, ground.parks.length, true); p2 += 4;
    gv.setUint32(p2, ground.land.length, true); p2 += 4;
    gv.setInt32(p2, Math.round(lat0 * 1e6), true); p2 += 4;
    gv.setInt32(p2, Math.round(lon0 * 1e6), true); p2 += 4;
    for (const r of ground.roads) {
        gv.setUint8(p2, r.cls); p2 += 1;
        gv.setUint8(p2, Math.min(255, r.pts.length)); p2 += 1;
        gv.setUint16(p2, 0, true); p2 += 2;
        for (const [x, y] of r.pts) {
            gv.setInt16(p2, x, true); p2 += 2;
            gv.setInt16(p2, y, true); p2 += 2;
        }
    }
    for (const w of ground.water) putPoly(w);
    for (const k of ground.parks) putPoly(k);
    for (const l of ground.land) putPoly(l);
    await writeFile(join(OUT_DIR, 'city-ground.bin'), Buffer.from(gbuf, 0, p2));

    const tall = buildings.filter(b => b.h >= 50).length;
    const tallest = buildings.slice(0, 3).map(b => `${b.h}m`).join(', ');
    console.log(`\n  kept          ${buildings.length} buildings (${tall} over 50m)`);
    console.log(`  tallest       ${tallest}`);
    console.log(`  skipped       ${skippedNoHeight} with no height, ${skippedShort} under ${MIN_HEIGHT_M}m`);
    console.log(`  city.bin      ${(bytes / 1024).toFixed(1)} kB`);
    console.log(`  roads         ${ground.roads.length} ways, ${ground.water.length} water, ${ground.parks.length} parks, ${ground.land.length} islands`);
    console.log(`  city-ground.bin ${(p2 / 1024).toFixed(1)} kB`);
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
