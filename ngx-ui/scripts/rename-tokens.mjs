#!/usr/bin/env node
/**
 * One-time migration: rename COLOR token references --mat-sys-<x> -> --ui-<x>
 * across app + lib source. Scoped to ONLY the color tokens that the generator
 * emits as --ui-* (read authoritatively from the alias mixin). Non-color
 * --mat-sys-* tokens (typography, corner, state-layer, elevation) are left
 * untouched because they have no --ui-* equivalent and are still supplied by
 * mat.theme() during the migration.
 *
 * Usage:
 *   node scripts/rename-tokens.mjs           # dry run -> writes .rename-report.json
 *   node scripts/rename-tokens.mjs --apply   # actually rewrites files
 */
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, join, relative } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(__dirname, '../../..'); // libs/ngx-ui/scripts -> repo root
const GEN = resolve(__dirname, '../src/lib/styles/themes/_generated-colors.scss');
const REPORT = resolve(__dirname, '.rename-report.json');
const APPLY = process.argv.includes('--apply');

// --- 1. Authoritative color-suffix list from the alias mixin ---
const aliasSrc = readFileSync(GEN, 'utf8');
const suffixes = [...aliasSrc.matchAll(/--mat-sys-([a-z0-9-]+):\s*var\(--ui-/g)]
    .map(m => m[1]);
const uniqueSuffixes = [...new Set(suffixes)];
// Longest-first so multi-part tokens are tried before their prefixes (defensive;
// the boundary lookahead already prevents prefix collisions).
uniqueSuffixes.sort((a, b) => b.length - a.length);

// --- 2. Source roots + skip rules ---
const ROOTS = ['apps', 'libs'];
const SKIP_DIRS = new Set([
    'node_modules', 'dist', '.angular', '.turbo', 'coverage', '.git', 'generated',
]);
const EXTS = ['.scss', '.css', '.ts', '.html'];
// Files whose --mat-sys-* definitions are intentional (the alias bridges):
const SKIP_FILES = new Set([
    resolve(__dirname, '../src/lib/styles/themes/_generated-colors.scss'),
    resolve(__dirname, '../src/lib/styles/themes/_static-tokens.scss'),
]);

function walk(dir, out) {
    let entries;
    try { entries = readdirSync(dir); } catch { return; }
    for (const name of entries) {
        const full = join(dir, name);
        let st;
        try { st = statSync(full); } catch { continue; }
        if (st.isDirectory()) {
            if (SKIP_DIRS.has(name)) continue;
            walk(full, out);
        } else if (EXTS.some(e => name.endsWith(e))) {
            if (!SKIP_FILES.has(full)) out.push(full);
        }
    }
}

const files = [];
for (const r of ROOTS) walk(join(REPO, r), files);

// --- 3. Build one combined regex with exact-token boundary ---
// Match --mat-sys-<suffix> NOT followed by another name char (so
// --mat-sys-surface won't eat into --mat-sys-surface-container).
const alt = uniqueSuffixes.map(s => s.replace(/[-]/g, '\\-')).join('|');
const re = new RegExp(`--mat-sys-(${alt})(?![a-zA-Z0-9-])`, 'g');

const changed = [];
let totalRepl = 0;
for (const f of files) {
    const src = readFileSync(f, 'utf8');
    let count = 0;
    const next = src.replace(re, (_m, suf) => { count++; return `--ui-${suf}`; });
    if (count > 0) {
        changed.push({ file: relative(REPO, f), replacements: count });
        totalRepl += count;
        if (APPLY) writeFileSync(f, next, 'utf8');
    }
}

changed.sort((a, b) => b.replacements - a.replacements);
const report = {
    mode: APPLY ? 'APPLIED' : 'DRY-RUN',
    colorSuffixCount: uniqueSuffixes.length,
    filesScanned: files.length,
    filesChanged: changed.length,
    totalReplacements: totalRepl,
    changed,
};
writeFileSync(REPORT, JSON.stringify(report, null, 2), 'utf8');
console.log(`${report.mode}: ${totalRepl} replacements across ${changed.length} files (scanned ${files.length}). Report -> ${relative(REPO, REPORT)}`);
