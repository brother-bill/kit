#!/usr/bin/env node
/**
 * ngx-ui design-token generator
 * ------------------------------
 * Replaces Angular Material's `mat.theme()` color engine with the *same* HCT
 * algorithm (`@material/material-color-utilities`) — but with zero Material
 * components pulled in. Reads `theme.config.json`, emits a Sass partial of
 * brand-neutral `--ui-*` custom properties for light + dark, plus a
 * `--mat-sys-* -> --ui-*` alias layer so existing consumers keep working
 * during the migration.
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
const CONFIG_PATH = resolve(STYLES, 'themes/theme.config.json');
const OUT_PATH = resolve(STYLES, 'themes/_generated-colors.scss');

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

// Semantic roles Material never provided — hand-authored, AA-checked.
// (success/warn/info families the app already relies on.)
const SEMANTIC = {
    light: {
        success: '#2e7d32', 'on-success': '#ffffff',
        'success-container': '#c8e6c9', 'on-success-container': '#1b5e20',
        warn: '#ef6c00', 'on-warn': '#ffffff',
        // on-warn-container darkened from #e65100 (2.99:1 — failed WCAG AA) to
        // #7a2800 (7.77:1 on the #ffe0b2 container).
        'warn-container': '#ffe0b2', 'on-warn-container': '#7a2800',
        info: '#1976d2', 'on-info': '#ffffff',
        'info-container': '#bbdefb', 'on-info-container': '#0d47a1',
    },
    dark: {
        success: '#81c784', 'on-success': '#1b5e20',
        'success-container': '#1b5e20', 'on-success-container': '#c8e6c9',
        warn: '#ffb74d', 'on-warn': '#e65100',
        // warn-container darkened from #e65100 to #5d2e00 so light on-warn-container
        // (#ffe0b2) clears WCAG AA (8.92:1 vs the previous 2.99:1) in dark mode.
        'warn-container': '#5d2e00', 'on-warn-container': '#ffe0b2',
        info: '#64b5f6', 'on-info': '#0d47a1',
        'info-container': '#0d47a1', 'on-info-container': '#bbdefb',
    },
};

const kebab = s => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();

function buildScheme(seedHex, opts, isDark, contrast) {
    const source = Hct.fromInt(argbFromHex(seedHex));
    const overrides = ['tertiary', 'secondary', 'neutral'].filter(k => opts[k]);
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
        neutralVariantPalette: base.neutralVariantPalette,
    });
}

function colorsFor(isDark, cfg) {
    const scheme = buildScheme(cfg.seed, cfg, isDark, cfg.contrast ?? 0);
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

function main() {
    const cfg = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
    const light = colorsFor(false, cfg);
    const dark = colorsFor(true, cfg);

    const allKeys = [...new Set([...Object.keys(light), ...Object.keys(dark)])];
    const aliases = allKeys
        .map(k => `        --mat-sys-${k}: var(--ui-${k});`)
        .join('\n');

    const banner =
        `// ============================================================\n` +
        `// GENERATED by scripts/generate-theme.mjs — DO NOT EDIT BY HAND\n` +
        `// Seed: ${cfg.seed}  Tertiary: ${cfg.tertiary ?? '(derived)'}  Contrast: ${cfg.contrast ?? 0}\n` +
        `// Edit themes/theme.config.json then run: npm run gen:theme -w @singularity/ngx-ui\n` +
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

/// Back-compat: forward legacy --mat-sys-* names to the new --ui-* tokens.
/// Drop this mixin once all consumers use --ui-* directly.
@mixin mat-sys-aliases() {
${aliases}
}
`;
    writeFileSync(OUT_PATH, scss, 'utf8');
    console.log(`wrote ${OUT_PATH}`);
    console.log(`  ${Object.keys(light).length} light / ${Object.keys(dark).length} dark roles, ${allKeys.length} aliases`);
}

main();
