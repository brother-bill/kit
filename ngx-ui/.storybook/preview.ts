import type { Preview, Decorator } from '@storybook/angular';
import { applicationConfig } from '@storybook/angular';
import { importProvidersFrom } from '@angular/core';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { of } from 'rxjs';
import { provideLibUi } from '../src/lib/providers/lib-ui.providers';
// Self-hosted brand fonts (Fraunces + Public Sans) load via the storybook
// targets' `styles` arrays in angular.json — webpack has no loader for bare
// CSS imports here, so don't import them from this file.

/**
 * Many components use the `| translate` pipe, which requires the ngx-translate
 * root service. Stories don't load real locale files — a no-op loader lets the
 * pipe resolve and pass keys through as (non-empty, axe-safe) text.
 */
class StorybookTranslateLoader implements TranslateLoader {
    getTranslation() {
        return of({});
    }
}

const LOOKS = ['material', 'retro'] as const;
const MODES = ['light', 'dark'] as const;
const CONTRASTS = ['standard', 'high'] as const;
const UI_SCALES = ['1', '1.25'] as const;

/**
 * Mirrors what the app's ThemeService does at runtime: toggle the
 * look/mode/contrast classes on the <html> element. Driven by the toolbar
 * globals below.
 */
const themeDecorator: Decorator = (storyFn, context) => {
    const look = (context.globals['look'] as string) ?? 'material';
    const mode = (context.globals['mode'] as string) ?? 'light';
    const contrast = (context.globals['contrast'] as string) ?? 'standard';
    const html = document.documentElement;
    html.classList.remove('look-material', 'look-retro', 'light', 'dark', 'contrast-high');
    html.classList.add(`look-${look}`, mode);
    if (contrast === 'high') html.classList.add('contrast-high');
    return storyFn();
};

/**
 * Text-scaling stories: `parameters: { rootFontSize: '24px' }` renders a story
 * at an enlarged root font size — the ten-second check from responsive.md that
 * everything sized in rem/em grows instead of clipping. A decorator rather
 * than a `<style>` tag in the story template because Angular hoists template
 * styles into the (emulated-encapsulation) wrapper component, where an
 * `html { … }` rule matches nothing. Runs for every story, so stories without
 * the parameter actively reset the root — no leakage between stories.
 * Pair it with `docs: { disable: true }`: on the docs page all stories share
 * one document root, and the last-rendered story's setting would win.
 */
const rootFontSizeDecorator: Decorator = (storyFn, context) => {
    document.documentElement.style.fontSize = (context.parameters['rootFontSize'] as string) ?? '';
    return storyFn();
};

/**
 * High-DPI scaling: the `uiScale` toolbar global sets `--lib-ui-scale` on
 * `<html>`, the token `tokens()` reads for its `html { font-size }`
 * (styles/_tokens.scss), so `1.25` enlarges everything rem-sized in a story
 * by a quarter. The CSS variable is set directly — never through a service —
 * so VRT never depends on the viewport width. VRT renders every story at
 * both scales (`STORYBOOK_UI_SCALE` in test-runner.ts sets this global):
 * `1` into `material-light`, `1.25` into `material-light-ui-1.25`.
 * Runs for every story and writes `1` when the global is unset, so a scale
 * picked for one story cannot leak into the next.
 *
 * `rootFontSizeDecorator` wins over this one for stories that use it: its
 * inline `font-size` on `<html>` outranks the lib's `html { font-size }` rule
 * that consumes the variable, whatever `--lib-ui-scale` says.
 */
const uiScaleDecorator: Decorator = (storyFn, context) => {
    const scale = (context.globals['uiScale'] as string | undefined) ?? '1';
    document.documentElement.style.setProperty('--lib-ui-scale', scale);
    return storyFn();
};

const preview: Preview = {
    initialGlobals: { look: 'material', mode: 'light', contrast: 'standard', uiScale: '1' },
    globalTypes: {
        look: {
            description: 'Visual look',
            toolbar: { title: 'Look', icon: 'paintbrush', items: [...LOOKS], dynamicTitle: true },
        },
        mode: {
            description: 'Color mode',
            toolbar: { title: 'Mode', icon: 'circlehollow', items: [...MODES], dynamicTitle: true },
        },
        contrast: {
            description: 'Contrast level',
            toolbar: {
                title: 'Contrast',
                icon: 'contrast',
                items: [...CONTRASTS],
                dynamicTitle: true,
            },
        },
        uiScale: {
            description: 'UI scale (--lib-ui-scale, the root font-size multiplier)',
            toolbar: {
                title: 'UI scale',
                icon: 'zoom',
                items: UI_SCALES.map((value) => ({ value, title: `${value}×` })),
                dynamicTitle: true,
            },
        },
    },
    decorators: [
        themeDecorator,
        uiScaleDecorator,
        rootFontSizeDecorator,
        // Render every story under the same DI a real consumer app gets.
        applicationConfig({
            providers: [
                importProvidersFrom(
                    TranslateModule.forRoot({
                        loader: { provide: TranslateLoader, useClass: StorybookTranslateLoader },
                    }),
                ),
                ...provideLibUi(),
            ],
        }),
    ],
    parameters: {
        // addon-a11y: `test: 'error'` makes the Storybook test-runner fail on any
        // axe violation. WCAG 2.2 AA coverage via the four tag families.
        a11y: {
            test: 'error',
            options: {
                runOnly: {
                    type: 'tag',
                    values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'],
                },
            },
        },
    },
};

export default preview;
