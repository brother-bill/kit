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
 * Run: pnpm --filter @singularity/ngx-ui run gen:theme
 *
 * Also the package's `ngx-ui-gen-theme` bin: an app runs it from its own
 * `gen:theme` / `gen:theme:check` scripts with paths inside the app, so this
 * kit never names the apps that consume it.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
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
// existing caller is unaffected. Paths resolve against the working directory,
// which for a package script is the app's own directory:
//
//   "gen:theme":       "ngx-ui-gen-theme --config src/brand.config.json --out src/generated-colors.scss",
//   "gen:theme:check": "ngx-ui-gen-theme --check --config src/brand.config.json --out src/generated-colors.scss"
const argOf = flag => {
    const i = process.argv.indexOf(flag);
    return i === -1 ? null : process.argv[i + 1];
};
const CONFIG_PATH = resolve(process.cwd(), argOf('--config') ?? resolve(STYLES, 'themes/theme.config.json'));
const OUT_PATH = resolve(process.cwd(), argOf('--out') ?? resolve(STYLES, 'themes/_generated-colors.scss'));

// The package that owns the output file: the nearest package.json above it.
// The banner names that package's `gen:theme`, so the header says how to
// regenerate the file wherever it lives, and it does not depend on the working
// directory or on how the generator was invoked (pnpm script, bin, plain node).
function owningPackageName(file) {
    let dir = dirname(file);
    for (;;) {
        const manifest = resolve(dir, 'package.json');
        if (existsSync(manifest)) {
            const { name } = JSON.parse(readFileSync(manifest, 'utf8'));
            if (name) return name;
        }
        const parent = dirname(dir);
        if (parent === dir) return null;
        dir = parent;
    }
}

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
    // Dedicated high-contrast variants for the `.contrast-high` axis, mirroring
    // how mcu contrast-1.0 pushes accent roles toward the extremes. The standard
    // hexes clear 4.5:1 on resting surfaces but not on hover-composited ones:
    // hc-light success #286d2c hit 4.29:1 on surface-container (#dee4de) under
    // an 8% black hover wash (caught by the storybook hover-contrast sweep on
    // the sidenav-nav trailing balances).
    lightHc: {
        // success from #286d2c to #0a3d10: 8.4:1 on the hovered container.
        success: '#0a3d10', 'on-success': '#ffffff',
        'success-container': '#c8e6c9', 'on-success-container': '#0a3d10',
        warn: '#7a2800', 'on-warn': '#ffffff',
        'warn-container': '#ffe0b2', 'on-warn-container': '#5d2e00',
        info: '#0d47a1', 'on-info': '#ffffff',
        'info-container': '#bbdefb', 'on-info-container': '#002e69',
    },
    darkHc: {
        success: '#a5d6a7', 'on-success': '#0a3d10',
        'success-container': '#1b5e20', 'on-success-container': '#c8e6c9',
        warn: '#ffcc80', 'on-warn': '#5d2e00',
        'warn-container': '#5d2e00', 'on-warn-container': '#ffe0b2',
        info: '#90caf9', 'on-info': '#002e69',
        'info-container': '#0d47a1', 'on-info-container': '#bbdefb',
    },
};


// --- Non-color brand tokens -------------------------------------------------
// Color alone does not make two apps look like different products. Shape,
// density and type carry at least as much of an identity, and leaving them out
// is why an app that wanted a different radius had to write CSS after the
// include -- which is how the fleet console accumulated 2,624 lines of its own.
//
// These are PRESETS, not free-form values, because the point is a small number
// of coherent choices an app picks from, not another surface to hand-tune.

const RADIUS = {
    // Instrument panels, dense operator surfaces. Corners you can aim at.
    sharp: {
        '--radius-none': '0', '--radius-sm': '2px', '--radius-md': '3px',
        '--radius-lg': '4px', '--radius-xl': '6px', '--radius-2xl': '8px',
        '--radius-full': '9999px',
        '--button-radius': '3px', '--card-radius': '4px',
        '--input-radius': '3px', '--dialog-radius': '6px',
    },
    // The library default, restated so an app can name it explicitly.
    soft: {
        '--radius-none': '0', '--radius-sm': '4px', '--radius-md': '6px',
        '--radius-lg': '8px', '--radius-xl': '12px', '--radius-2xl': '16px',
        '--radius-full': '9999px',
        '--button-radius': '6px', '--card-radius': '12px',
        '--input-radius': '6px', '--dialog-radius': '12px',
    },
    // Consumer-facing. Marketing and onboarding surfaces.
    round: {
        '--radius-none': '0', '--radius-sm': '8px', '--radius-md': '12px',
        '--radius-lg': '16px', '--radius-xl': '20px', '--radius-2xl': '24px',
        '--radius-full': '9999px',
        '--button-radius': '20px', '--card-radius': '16px',
        '--input-radius': '12px', '--dialog-radius': '20px',
    },
    // Zero geometry: panes, not cards. `full` stays a circle so status dots
    // and avatars survive; dialogs keep 2px so the one floating surface reads
    // as an object rather than a tear in the grid.
    terminal: {
        '--radius-none': '0', '--radius-sm': '0', '--radius-md': '0',
        '--radius-lg': '0', '--radius-xl': '0', '--radius-2xl': '0',
        '--radius-full': '9999px',
        '--button-radius': '0', '--card-radius': '0',
        '--input-radius': '0', '--dialog-radius': '2px',
    },
};

const DENSITY = {
    // 32px controls, for a console showing forty rows at once. Still clears the
    // WCAG 2.2 AA 24x24 target minimum, and comfortably so.
    compact: {
        '--button-min-height': '32px',
        '--input-height': '32px',
        '--toolbar-height': '52px',
        '--sidenav-item-height': '40px',
    },
    // The library default, restated so an app can name it explicitly.
    // Shell chrome (toolbar, nav items) is rem so it keeps pace with a fluid
    // or user-enlarged root font; control boxes stay px per the responsive
    // contract (WCAG 2.2 §2.5.8 specifies hit targets in CSS pixels).
    comfortable: {
        '--button-min-height': '40px',
        '--input-height': '40px',
        '--toolbar-height': '4rem',
        '--sidenav-item-height': '3rem',
    },
    // Tighter than compact. 28px still clears WCAG 2.2 §2.5.8's 24x24 target
    // minimum with 4px of headroom — an app choosing this owns verifying its
    // own hit boxes, because nothing below 32px has margin for sloppy padding.
    terminal: {
        '--button-min-height': '28px',
        '--input-height': '28px',
        '--toolbar-height': '44px',
        '--sidenav-item-height': '32px',
    },
};

/**
 * The non-color half of a brand, as complete custom-property names.
 *
 * Names are written out in full rather than prefixed on emit, because this
 * repo's token namespace is genuinely mixed: the M3 roles and type are
 * `--ui-*`, while shape and component sizing are bare (`--radius-md`,
 * `--button-min-height`). Guessing a prefix here would silently write
 * `--ui-radius-md`, which nothing reads.
 *
 * Returns {} when the config names none of these, so an app that only cares
 * about color emits nothing and behaves exactly as it did before.
 */
function brandTokens(cfg) {
    const out = {};

    if (cfg.type) {
        // Full stacks, not single families: a brand that names one face with no
        // fallback renders in Times on the first machine that lacks it.
        if (cfg.type.ui) out['--ui-font-family'] = cfg.type.ui;
        if (cfg.type.display) out['--ui-font-family-display'] = cfg.type.display;
        if (cfg.type.mono) out['--ui-font-family-mono'] = cfg.type.mono;
        // Human-authored text (briefs, notes, questions) in an otherwise
        // machine-voiced app. Read via `.prose` — a token nothing reads is a
        // bug, not a feature.
        if (cfg.type.prose) out['--ui-font-family-prose'] = cfg.type.prose;
    }

    if (cfg.shape) {
        const scale = RADIUS[cfg.shape];
        if (!scale) throw new Error(`unknown shape "${cfg.shape}" — one of: ${Object.keys(RADIUS).join(', ')}`);
        Object.assign(out, scale);
    }

    if (cfg.density) {
        const scale = DENSITY[cfg.density];
        if (!scale) throw new Error(`unknown density "${cfg.density}" — one of: ${Object.keys(DENSITY).join(', ')}`);
        Object.assign(out, scale);
    }

    return out;
}

// --- Game tokens (optional `game` block) ------------------------------------
// A game's controls (libGameBtn, libGameRange, the game focus ring) are themed
// by `--lib-game-*` custom properties. An app that has them names its values
// here instead of hand-setting them, so they pass the same contrast gate as
// its palette. Every key is optional; an omitted one keeps the library's
// neutral default. Colors are hex or rgba(); a translucent fill is checked
// composited over each of `backdrops`: what the buttons stand on, so every
// background a panel or a dialog paints is named there.
//
//   "game": {
//     "backdrops": ["#000000"],
//     "font": "<stack>",                  // default: inherited from the panel
//     "ring":     { "color", "strongWidth", "strongFrame", "strongFrameColor" },
//     "selected": { "bg", "bgHover", "border", "text", "stripe", "stripeWidth" },
//     "button": {
//       "secondary": { "bg", "bgHover", "bgActive", "border", "borderHover", "text", "borderWidth", "radius", "padding" },
//       "primary":   { "bg", "bgHover", "border", "borderHover", "text", "borderWidth", "radius" },
//       "card":      { "padding", "gap", "borderWidth", "radius" },
//       "minHeight", "lineHeight", "display", "gap", "activeX", "activeY"
//     },
//     "range": { "accent", "minHeight" }
//   }

const GAME_KEYS = {
    font: '--lib-game-btn-font-family',
    'ring.color': ['--lib-game-btn-focus-ring', '--lib-game-ring-color'],
    'ring.strongWidth': '--lib-game-ring-strong-width',
    'ring.strongFrame': '--lib-game-ring-strong-frame',
    'ring.strongFrameColor': '--lib-game-ring-strong-frame-color',
    'selected.bg': '--lib-game-btn-bg-selected',
    'selected.bgHover': '--lib-game-btn-bg-selected-hover',
    'selected.border': '--lib-game-btn-border-color-selected',
    'selected.text': '--lib-game-btn-color-selected',
    'selected.stripe': '--lib-game-btn-selected-stripe-color',
    'selected.stripeWidth': '--lib-game-selected-stripe',
    'button.secondary.bg': '--lib-game-btn-bg',
    'button.secondary.bgHover': '--lib-game-btn-bg-hover',
    'button.secondary.borderHover': '--lib-game-btn-border-color-hover',
    'button.secondary.bgActive': '--lib-game-btn-bg-active',
    'button.secondary.border': '--lib-game-btn-border-color',
    'button.secondary.text': '--lib-game-btn-color',
    'button.secondary.borderWidth': '--lib-game-btn-border-width',
    'button.secondary.radius': '--lib-game-btn-radius',
    'button.secondary.padding': '--lib-game-btn-padding',
    'button.primary.bg': '--lib-game-btn-bg-primary',
    'button.primary.bgHover': '--lib-game-btn-bg-primary-hover',
    'button.primary.borderHover': '--lib-game-btn-border-color-primary-hover',
    'button.primary.border': '--lib-game-btn-border-color-primary',
    'button.primary.text': '--lib-game-btn-color-primary',
    'button.primary.borderWidth': '--lib-game-btn-border-width-primary',
    'button.primary.radius': '--lib-game-btn-radius-primary',
    'button.card.padding': '--lib-game-btn-card-padding',
    'button.card.gap': '--lib-game-btn-card-gap',
    'button.card.borderWidth': '--lib-game-btn-card-border-width',
    'button.card.radius': '--lib-game-btn-card-radius',
    'button.minHeight': '--lib-game-btn-min-height',
    'button.lineHeight': '--lib-game-btn-line-height',
    'button.display': '--lib-game-btn-display',
    'button.gap': '--lib-game-btn-gap',
    'button.activeX': '--lib-game-btn-active-x',
    'button.activeY': '--lib-game-btn-active-y',
    'range.accent': '--lib-game-range-accent',
    'range.minHeight': '--lib-game-range-min-height',
};

const pathGet = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);

function gameTokens(cfg) {
    const out = {};
    if (!cfg.game) return out;
    for (const [path, names] of Object.entries(GAME_KEYS)) {
        const value = pathGet(cfg.game, path);
        if (value == null) continue;
        for (const name of [names].flat()) out[name] = String(value);
    }
    return out;
}

/** `#rrggbb` or `rgba(r, g, b, a)` -> [r, g, b, a]. */
function parseColor(value) {
    const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value);
    if (hex) return [parseInt(hex[1], 16), parseInt(hex[2], 16), parseInt(hex[3], 16), 1];
    const rgba = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(value);
    if (rgba) return [Number(rgba[1]), Number(rgba[2]), Number(rgba[3]), rgba[4] == null ? 1 : Number(rgba[4])];
    throw new Error(`game: "${value}" is not a #rrggbb or rgba() color (the contrast gate has to read it)`);
}

/** `value` composited over the opaque `under`, as #rrggbb. */
function over(value, underHex) {
    const [r, g, b, a] = parseColor(value);
    const [ur, ug, ub] = parseColor(underHex);
    const mix = (c, u) => Math.round(c * a + u * (1 - a)).toString(16).padStart(2, '0');
    return `#${mix(r, ur)}${mix(g, ug)}${mix(b, ub)}`;
}

/**
 * The game block's contrast gate, refusing a failing palette like the color
 * gate does: text 4.5:1 on every fill it sits on (1.4.3), and 3:1 for the
 * non-text cues a player steers by (1.4.11, 2.4.11) — the focus ring on every
 * button fill, the selected stripe on the selected fill, the range accent on
 * the backdrop, and the primary button itself on the backdrop, by its fill or
 * by its edge. Fills are composited over each backdrop, so a panel that gets
 * another background fails here until its button reads on it.
 */
function validateGame(cfg) {
    const game = cfg.game;
    if (!game) return [];
    const failures = [];
    const backdrops = game.backdrops ?? [];
    if (backdrops.length === 0) {
        return ['  game: name at least one backdrop (what the panels sit on) so fills can be checked'];
    }
    const sec = game.button?.secondary ?? {};
    const pri = game.button?.primary ?? {};
    const sel = game.selected ?? {};
    const fills = [
        ['secondary', sec.bg, sec.text],
        ['secondary hover', sec.bgHover ?? sec.bg, sec.text],
        ['secondary pressed', sec.bgActive ?? sec.bg, sec.text],
        ['primary', pri.bg, pri.text],
        ['primary hover', pri.bgHover ?? pri.bg, pri.text],
        ['selected', sel.bg, sel.text],
        ['selected hover', sel.bgHover ?? sel.bg, sel.text],
    ].filter(([, bg]) => bg != null);
    const check = (what, fg, bg, min) => {
        const ratio = contrastRatio(fg, bg);
        if (ratio < min) failures.push(`  game: ${what} = ${ratio.toFixed(2)}:1 (need ${min}:1)`);
    };
    for (const backdrop of backdrops) {
        for (const [name, bg, text] of fills) {
            const fill = over(bg, backdrop);
            if (text != null) check(`${name} text on its fill over ${backdrop}`, over(text, fill), fill, 4.5);
            if (game.ring?.color != null) check(`focus ring on the ${name} fill over ${backdrop}`, over(game.ring.color, fill), fill, 3);
        }
        if (sel.stripe != null && sel.bg != null) {
            const fill = over(sel.bg, backdrop);
            check(`selected stripe on the selected fill over ${backdrop}`, over(sel.stripe, fill), fill, 3);
        }
        for (const [name, bg, border] of [
            ['primary', pri.bg, pri.border],
            ['primary hover', pri.bgHover ?? pri.bg, pri.borderHover ?? pri.border],
        ]) {
            if (bg == null) continue;
            // The edge is painted over the button's own fill.
            const fill = over(bg, backdrop);
            const parts = [fill, ...(border != null ? [over(border, fill)] : [])];
            const best = parts.reduce((a, b) => (contrastRatio(a, backdrop) >= contrastRatio(b, backdrop) ? a : b));
            check(`${name} button (its fill or its edge) against the panel ${backdrop}`, best, backdrop, 3);
        }
        if (game.range?.accent != null) check(`range accent on ${backdrop}`, over(game.range.accent, backdrop), backdrop, 3);
    }
    return failures;
}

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

// An app may move a role to another tone of the palette it already comes from
// (`"tones": { "dark": { "on-surface": 96 } }` in its config): the hue and
// chroma stay the palette's, so the look holds, and the result goes through
// the same contrast gate as every other role. Standard contrast only — the
// high-contrast axis keeps mcu's contrast-1.0 roles. tt-budget uses it to lift
// its dark-mode text towards white without turning on high contrast.
function applyTones(out, scheme, tones, modeName) {
    for (const [token, tone] of Object.entries(tones ?? {})) {
        const role = ROLES.find(r => kebab(r) === token);
        if (!role) throw new Error(`tones.${modeName}: "${token}" is not a color role (one of: ${ROLES.map(kebab).join(', ')})`);
        if (typeof tone !== 'number' || tone < 0 || tone > 100) {
            throw new Error(`tones.${modeName}.${token}: ${tone} is not a tone from 0 to 100`);
        }
        out[token] = hexFromArgb(MaterialDynamicColors[role].palette(scheme).tone(tone));
    }
}

function colorsFor(isDark, cfg, contrastOverride) {
    const contrast = contrastOverride ?? cfg.contrast ?? 0;
    const scheme = buildScheme(cfg.seed, cfg, isDark, contrast);
    const mdc = MaterialDynamicColors;
    const out = {};
    for (const role of ROLES) {
        const dc = mdc[role];
        if (dc && typeof dc.getArgb === 'function') {
            out[kebab(role)] = hexFromArgb(dc.getArgb(scheme));
        }
    }
    // Hand-authored semantics follow the contrast axis like the mcu roles do.
    const hc = contrast >= 1;
    if (!hc) {
        const mode = isDark ? 'dark' : 'light';
        applyTones(out, scheme, cfg.tones?.[mode], mode);
    }
    Object.assign(out, SEMANTIC[isDark ? (hc ? 'darkHc' : 'dark') : hc ? 'lightHc' : 'light']);
    return out;
}

const emitVars = (map, indent) =>
    Object.entries(map).map(([k, v]) => `${indent}--ui-${k}: ${v};`).join('\n');

// Sass map form of the same palette. The mixins stay for back-compat; the maps
// are what an app hands to `look($brand: ...)` so the library keeps ownership
// of the selectors and nothing is emitted twice.
const emitMap = (name, map) => {
    const entries = Object.entries(map);
    if (entries.length === 0) return `$${name}: ();`;
    return (
        `$${name}: (\n` +
        // Quoted values: a font stack contains commas and would otherwise be
        // read as extra map entries.
        entries
            .map(([k, v]) => {
                const raw = String(v);
                // A font stack has commas, which Sass would read as further map
                // entries, so it has to be a quoted string. Double quotes: the
                // stacks themselves quote family names with single ones.
                const needsQuoting = /[,\s]/.test(raw);
                return `    '${k}': ${needsQuoting ? `#{"${raw.replace(/"/g, '\\"')}"}` : raw},`;
            })
            .join('\n') +
        `\n);`
    );
};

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

// Only a config with a \`game\` block gets this (every other app's output is
// unchanged): its tokens include the game's --lib-game-* values.
const DECLARE_TOKENS = `
/// The tokens above (including the \`game\` block's --lib-game-* values) as
/// declarations, for an app that sets them on its own root rather than
/// through look(\$brand: ...) — pmd-online has no look class:
/// \`:root { @include brand.declare-tokens(); }\`
@mixin declare-tokens() {
    @each \$name, \$value in \$tokens {
        #{\$name}: #{\$value};
    }
}
`;

function regenerateCommand(outPath) {
    const pkg = owningPackageName(outPath);
    return pkg ? `pnpm --filter ${pkg} run gen:theme` : 'pnpm run gen:theme';
}

function main() {
    const checkOnly = process.argv.includes('--check');
    const cfg = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
    const light = colorsFor(false, cfg);
    const dark = colorsFor(true, cfg);
    // High-contrast variants (mcu contrastLevel 1.0) for the `.contrast-high`
    // theme axis, including the dedicated SEMANTIC.lightHc/darkHc hexes.
    const lightHc = colorsFor(false, cfg, 1.0);
    const darkHc = colorsFor(true, cfg, 1.0);
    const tokens = { ...brandTokens(cfg), ...gameTokens(cfg) };

    const failures = [
        ...validateContrast(light, 'light'),
        ...validateContrast(dark, 'dark'),
        ...validateContrast(lightHc, 'light-hc'),
        ...validateContrast(darkHc, 'dark-hc'),
        ...validateGame(cfg),
    ];
    if (failures.length > 0) {
        console.error('WCAG AA contrast gate FAILED — palette not written:');
        for (const f of failures) console.error(f);
        process.exit(1);
    }
    console.log('contrast gate: all color/on-color pairs pass WCAG AA (4.5:1)');
    if (cfg.game) console.log('contrast gate: game text 4.5:1, ring/stripe/accent and the primary button 3:1 on every fill and backdrop');

    const banner =
        `// ============================================================\n` +
        `// GENERATED by scripts/generate-theme.mjs — DO NOT EDIT BY HAND\n` +
        `// Seed: ${cfg.seed}  Tertiary: ${cfg.tertiary ?? '(derived)'}\n` +
        `// Neutral: ${cfg.neutral ?? '(derived from seed)'}  Contrast: ${cfg.contrast ?? 0}\n` +
        `// Config: ${cfg.name ? cfg.name + ' — ' : ''}${CONFIG_PATH.split('/').slice(-3).join('/')}\n` +
        `// Regenerate: ${regenerateCommand(OUT_PATH)}\n` +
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

// Non-color brand tokens: type families, radius scale, control density.
// Empty when the config names none of them, in which case the library's own
// values stand and nothing is emitted.
${emitMap('tokens', tokens)}
${cfg.game ? DECLARE_TOKENS : ''}
/// Everything this file defines, in the shape look() expects.
$brand: (
    'light': $colors-light,
    'dark': $colors-dark,
    'light-hc': $colors-light-hc,
    'dark-hc': $colors-dark-hc,
    'tokens': $tokens,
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
