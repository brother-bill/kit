#!/usr/bin/env node
/**
 * ngx-ui design-token generator
 * ------------------------------
 * Replaces Angular Material's `mat.theme()` color engine with the *same* HCT
 * algorithm (`@material/material-color-utilities`) — but with zero Material
 * components pulled in. Reads `theme.config.json`, emits a Sass partial of
 * brand-neutral `--ui-*` custom properties for light + dark. (The former
 * `--mat-sys-*` alias layer has been removed — all consumers read `--ui-*`
 * directly.)
 *
 * Run: npm run gen:theme -w @singularity/ngx-ui
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import {
    Hct,
    SchemeTonalSpot,
    DynamicScheme,
    MaterialDynamicColors,
    argbFromHex,
    hexFromArgb,
    TonalPalette,
} from '@material/material-color-utilities';

const __dirname = dirname(fileURLToPath(import.meta.url));
const STYLES = resolve(__dirname, '../src/lib/styles');

// An app owns its own palette by passing its own config and output path — that
// is what makes two apps on this system look like different products rather
// than one product with different words in it. Defaults are ngx-ui's, so every
// existing caller is unaffected.
//
//   node scripts/generate-theme.mjs \
//     --config ../../apps/client-time/src/brand.config.json \
//     --out    ../../apps/client-time/src/generated-colors.scss
const argOf = flag => {
    const i = process.argv.indexOf(flag);
    return i === -1 ? null : process.argv[i + 1];
};
const CONFIG_PATH = resolve(process.cwd(), argOf('--config') ?? resolve(STYLES, 'themes/theme.config.json'));
const OUT_PATH = resolve(process.cwd(), argOf('--out') ?? resolve(STYLES, 'themes/_generated-colors.scss'));

// --- M3 color roles (camelCase accessor -> kebab token name) ---
const ROLES = [
    'primary', 'onPrimary', 'primaryContainer', 'onPrimaryContainer',
    'secondary', 'onSecondary', 'secondaryContainer', 'onSecondaryContainer',
    'tertiary', 'onTertiary', 'tertiaryContainer', 'onTertiaryContainer',
    'error', 'onError', 'errorContainer', 'onErrorContainer',
    'background', 'onBackground',
    'surface', 'onSurface', 'onSurfaceVariant', 'surfaceVariant',
    'surfaceDim', 'surfaceBright',
    'surfaceContainerLowest', 'surfaceContainerLow', 'surfaceContainer',
    'surfaceContainerHigh', 'surfaceContainerHighest',
    'outline', 'outlineVariant', 'surfaceTint', 'shadow', 'scrim',
    'inverseSurface', 'inverseOnSurface', 'inversePrimary',
];

// Semantic roles Material never provided — hand-authored.
// (success/warn/info families the app already relies on.)
// Every X / on-X pair below is validated to WCAG AA 4.5:1 by validateContrast()
// at generation time — the script refuses to emit a failing palette.
const SEMANTIC = {
    light: {
        // success darkened from #2e7d32 (4.18:1 on surface-container-high —
        // failed AA for text like sidenav balances, caught by the storybook
        // hover-contrast sweep) to #286d2c (5.16:1 there, 6.34:1 with white).
        success: '#286d2c', 'on-success': '#ffffff',
        'success-container': '#c8e6c9', 'on-success-container': '#1b5e20',
        // warn darkened from #ef6c00 (3.1:1 with white — failed AA) to #b34c00.
        warn: '#b34c00', 'on-warn': '#ffffff',
        // on-warn-container darkened from #e65100 (2.99:1 — failed WCAG AA) to
        // #7a2800 (7.77:1 on the #ffe0b2 container).
        'warn-container': '#ffe0b2', 'on-warn-container': '#7a2800',
        // info darkened from #1976d2 (4.6:1 borderline) to #1565c0.
        info: '#1565c0', 'on-info': '#ffffff',
        'info-container': '#bbdefb', 'on-info-container': '#0d47a1',
    },
    dark: {
        // on-success darkened from #1b5e20 (3.9:1 — failed AA) to #0a3d10.
        success: '#81c784', 'on-success': '#0a3d10',
        'success-container': '#1b5e20', 'on-success-container': '#c8e6c9',
        // on-warn darkened from #e65100 (2.2:1 — failed AA badly) to #7a2800.
        warn: '#ffb74d', 'on-warn': '#7a2800',
        // warn-container darkened from #e65100 to #5d2e00 so light on-warn-container
        // (#ffe0b2) clears WCAG AA (8.92:1 vs the previous 2.99:1) in dark mode.
        'warn-container': '#5d2e00', 'on-warn-container': '#ffe0b2',
        // on-info darkened from #0d47a1 (3.9:1 — failed AA) to #002e69.
        info: '#64b5f6', 'on-info': '#002e69',
        'info-container': '#0d47a1', 'on-info-container': '#bbdefb',
    },
};

const kebab = s => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();

function buildScheme(seedHex, opts, isDark, contrast) {
    const source = Hct.fromInt(argbFromHex(seedHex));
    const overrides = ['tertiary', 'secondary', 'neutral', 'neutralVariant'].filter(k => opts[k]);
    // No hue overrides -> let TonalSpot derive everything from the seed (pure M3).
    if (overrides.length === 0) {
        return new SchemeTonalSpot(source, isDark, contrast);
    }
    // Otherwise build a DynamicScheme swapping in the overridden tonal palettes.
    const base = new SchemeTonalSpot(source, isDark, contrast);
    const pal = hex => TonalPalette.fromInt(argbFromHex(hex));
    return new DynamicScheme({
        sourceColorArgb: source.toInt(),
        variant: base.variant,
        isDark,
        contrastLevel: contrast,
        primaryPalette: base.primaryPalette,
        secondaryPalette: opts.secondary ? pal(opts.secondary) : base.secondaryPalette,
        tertiaryPalette: opts.tertiary ? pal(opts.tertiary) : base.tertiaryPalette,
        neutralPalette: opts.neutral ? pal(opts.neutral) : base.neutralPalette,
        // Outlines and surface-variant come from the neutral-VARIANT palette. Left
        // seed-derived it stays the accent's hue while the surfaces move, so an
        // app with an authored petrol ground kept green borders. It follows the
        // authored neutral by default; `neutralVariant` overrides it explicitly.
        neutralVariantPalette: opts.neutralVariant
            ? pal(opts.neutralVariant)
            : opts.neutral
              ? pal(opts.neutral)
              : base.neutralVariantPalette,
    });
}

function colorsFor(isDark, cfg, contrastOverride) {
    const scheme = buildScheme(cfg.seed, cfg, isDark, contrastOverride ?? cfg.contrast ?? 0);
    const mdc = MaterialDynamicColors;
    const out = {};
    for (const role of ROLES) {
        const dc = mdc[role];
        if (dc && typeof dc.getArgb === 'function') {
            out[kebab(role)] = hexFromArgb(dc.getArgb(scheme));
        }
    }
    Object.assign(out, SEMANTIC[isDark ? 'dark' : 'light']);
    return out;
}

const emitVars = (map, indent) =>
    Object.entries(map).map(([k, v]) => `${indent}--ui-${k}: ${v};`).join('\n');

// Sass map form of the same palette. The mixins stay for back-compat; the maps
// are what an app hands to `look($brand: ...)` so the library keeps ownership
// of the selectors and nothing is emitted twice.
const emitMap = (name, map) =>
    `$${name}: (\n` +
    Object.entries(map).map(([k, v]) => `    '${k}': ${v},`).join('\n') +
    `\n);`;

// --- WCAG contrast gate ------------------------------------------------------
// The mcu core roles are AA "by construction", but the SEMANTIC block is
// hand-authored and the config is hand-edited — so verify everything and
// refuse to emit a palette with a failing color/on-color pair.

function relativeLuminance(hex) {
    const chan = h => {
        const c = parseInt(h, 16) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
    if (!m) throw new Error(`unparseable hex color: ${hex}`);
    return 0.2126 * chan(m[1]) + 0.7152 * chan(m[2]) + 0.0722 * chan(m[3]);
}

function contrastRatio(hexA, hexB) {
    const [l1, l2] = [relativeLuminance(hexA), relativeLuminance(hexB)].sort((a, b) => b - a);
    return (l1 + 0.05) / (l2 + 0.05);
}

/**
 * Every `on-X` token is asserted >= 4.5:1 against its `X` (WCAG 2.2 AA,
 * normal text). Advisory pairs that M3 doesn't strictly co-optimize are
 * warned about (not fatal) so regressions stay visible without blocking.
 */
function validateContrast(map, modeName) {
    const AA = 4.5;
    const failures = [];
    for (const key of Object.keys(map)) {
        const base = key.startsWith('on-') ? key.slice(3)
            : key === 'inverse-on-surface' ? 'inverse-surface'
            : null;
        if (!base || !(base in map)) continue;
        const ratio = contrastRatio(map[base], map[key]);
        if (ratio < AA) {
            failures.push(`  ${modeName}: --ui-${key} on --ui-${base} = ${ratio.toFixed(2)}:1 (need ${AA}:1)`);
        }
    }
    // Advisory: common cross-pairings components actually use.
    const advisory = [
        ['on-surface-variant', 'surface', 4.5],
        ['on-surface-variant', 'surface-container', 4.5],
        ['outline', 'surface', 3.0], // non-text UI boundary (WCAG 1.4.11)
    ];
    for (const [fg, bg, min] of advisory) {
        if (!(fg in map) || !(bg in map)) continue;
        const ratio = contrastRatio(map[bg], map[fg]);
        if (ratio < min) {
            console.warn(`  warn (${modeName}): --ui-${fg} on --ui-${bg} = ${ratio.toFixed(2)}:1 (< ${min}:1, advisory)`);
        }
    }
    return failures;
}

function main() {
    const checkOnly = process.argv.includes('--check');
    const cfg = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
    const light = colorsFor(false, cfg);
    const dark = colorsFor(true, cfg);
    // High-contrast variants (mcu contrastLevel 1.0) for the `.contrast-high`
    // theme axis. SEMANTIC hexes are shared with the standard palette — they
    // already clear 4.5:1; dedicated hc semantic hexes are a future refinement.
    const lightHc = colorsFor(false, cfg, 1.0);
    const darkHc = colorsFor(true, cfg, 1.0);

    const failures = [
        ...validateContrast(light, 'light'),
        ...validateContrast(dark, 'dark'),
        ...validateContrast(lightHc, 'light-hc'),
        ...validateContrast(darkHc, 'dark-hc'),
    ];
    if (failures.length > 0) {
        console.error('WCAG AA contrast gate FAILED — palette not written:');
        for (const f of failures) console.error(f);
        process.exit(1);
    }
    console.log('contrast gate: all color/on-color pairs pass WCAG AA (4.5:1)');

    const banner =
        `// ============================================================\n` +
        `// GENERATED by scripts/generate-theme.mjs — DO NOT EDIT BY HAND\n` +
        `// Seed: ${cfg.seed}  Tertiary: ${cfg.tertiary ?? '(derived)'}\n` +
        `// Neutral: ${cfg.neutral ?? '(derived from seed)'}  Contrast: ${cfg.contrast ?? 0}\n` +
        `// Config: ${cfg.name ? cfg.name + ' — ' : ''}${CONFIG_PATH.split('/').slice(-3).join('/')}\n` +
        `// Regenerate: pnpm --filter @singularity/ngx-ui run gen:theme${
            argOf('--config') ? ':' + (cfg.name ?? 'app') : ''
        }\n` +
        `// ============================================================\n`;

    const scss = `${banner}
/// Light-mode color roles. Include inside your light selector.
@mixin colors-light() {
${emitVars(light, '        ')}
}

/// Dark-mode color roles. Include inside your dark selector.
@mixin colors-dark() {
${emitVars(dark, '        ')}
}

/// High-contrast light roles (mcu contrast 1.0). Include inside your
/// light + .contrast-high selector, after colors-light().
@mixin colors-light-hc() {
${emitVars(lightHc, '        ')}
}

/// High-contrast dark roles (mcu contrast 1.0). Include inside your
/// dark + .contrast-high selector, after colors-dark().
@mixin colors-dark-hc() {
${emitVars(darkHc, '        ')}
}

// ── Map form ─────────────────────────────────────────────────────────
// Hand these to material.look(\$brand: ...) so the library emits them in
// its own selectors. Prefer this over the mixins above in an app: including a
// look AND then overriding its colors emits two palettes.

${emitMap('colors-light', light)}

${emitMap('colors-dark', dark)}

${emitMap('colors-light-hc', lightHc)}

${emitMap('colors-dark-hc', darkHc)}

/// Every palette this file defines, in the shape look() expects.
$brand: (
    'light': $colors-light,
    'dark': $colors-dark,
    'light-hc': $colors-light-hc,
    'dark-hc': $colors-dark-hc,
);
`;
    if (checkOnly) {
        // CI mode: validate contrast (above) and fail on uncommitted drift.
        const existing = readFileSync(OUT_PATH, 'utf8');
        if (existing !== scss) {
            console.error('--check: _generated-colors.scss is stale — run gen:theme and commit the result');
            process.exit(1);
        }
        console.log('--check: _generated-colors.scss is up to date');
        return;
    }

    writeFileSync(OUT_PATH, scss, 'utf8');
    console.log(`wrote ${OUT_PATH}`);
    console.log(`  ${Object.keys(light).length} light / ${Object.keys(dark).length} dark roles`);
}

main();
