# @singularity/ngx-sky

The marketing hero backdrop: a real star catalogue in WebGL2, a 3D skyline in
three.js, and an inline-SVG star field underneath that is complete on its own.

One component, `<ngx-sky>`. Fixed to the viewport, behind everything,
`aria-hidden` — content scrolls over it and nothing here reads `scrollY`.

```ts
import { NightSkyComponent } from '@singularity/ngx-sky';

@Component({
    imports: [NightSkyComponent],
    template: `
        <ngx-sky [city]="cityOn()" [nonDraggable]="['app-site-header']" />
        <main class="app"><router-outlet /></main>
    `,
})
```

## Three layers, and the bottom one is not a placeholder

- **BASE** — ~640 SVG stars over a nebula wash. Server-rendered, so it is in
  the prerendered HTML, and it is what a visitor gets when WebGL2 is missing,
  the context is lost, the chunk fails, or motion is off.
- **FIELD** — 8,920 real stars and the 88 constellation figures, in a WebGL2
  fragment shader, dynamically imported so it never reaches the initial bundle.
- **CITY** — an OpenStreetMap skyline in three.js, sharing the field's camera
  so that turning your head turns both by the same angle.

The two canvases crossfade between day and night with `ThemeService`
(`@singularity/ngx-utils`) and hold still under
`LibMotionService.enabled()` (`@singularity/ngx-ui`) — the app-level motion
switch, not a hand-written `prefers-reduced-motion` query.

## Inputs

| Input | Default | What it does |
|---|---|---|
| `city` | `true` | The 3D skyline over the stars. Off on pages that are for reading; the city is *parked* (hidden, paused, still on the GPU), not destroyed, so coming back costs one frame. |
| `assetBase` | `'/sky'` | Where the four `.bin` files are served from. See the asset glob below. |
| `surface` | `null` → `document.body` | What the drag listener is attached to — **not** the canvas, which every content band covers. An `HTMLElement`, or a selector resolved by `closest()` from inside the component and then by `document.querySelector`. |
| `dragSelector` | `'[data-sky-drag]'` | The region a drag may *start* in. A drag over body copy is someone selecting a sentence. |
| `nonDraggable` | `[]` | Extra selectors that never start a drag, on top of the built-in links / buttons / form controls / `[role="button"]`. This is where an app names its own chrome. |
| `interactive` | `true` | Whether dragging exists at all. Which *gestures* drag is still decided per event: mouse and pen do, touch never does. |
| `maxFps` | 60, or 30 on touch-only | Frame cap. On a device that cannot drag, the saved frames pay for full device resolution. |
| `pixelBudget` | renderer default | Device pixels per frame either canvas may fill. |
| `stats` | `false` | Frame time on `window.__skyStats`. `?city=stats` in the URL turns it on without a rebuild; `?city=off` suppresses the city the same way. |

## Outputs

| Output | Payload | When |
|---|---|---|
| `ready` | `void` | Both canvases are up and the loader has gone. Once per boot. |
| `hover` | `SkyHover \| null` | The constellation under the pointer, or null on leave. The component already draws its own tooltip from this. |

## Assets — copy them, do not re-host them by hand

The data ships inside this package at `assets/sky/`:
`stars.bin` (70 K), `constellations.bin` (4.3 K), `city.bin` (305 K),
`city-ground.bin` (106 K), and `ATTRIBUTION.md`. It is fetched at runtime, not
bundled, so a consumer has to copy it into its own output. In `angular.json`:

```json
{
    "glob": "**/*",
    "input": "node_modules/@singularity/ngx-sky/assets/sky",
    "output": "/sky"
}
```

**Through `node_modules`, not `../../libs/kit/ngx-sky/assets/sky`.** Each app here
is its own Angular workspace rooted at `apps/<app>`, and the builder rejects an
asset input that escapes it — `The ../../libs/kit/ngx-sky/assets/sky asset path
must be within the workspace root`. The package name resolves through the
workspace symlink pnpm already creates, so it works from any app and does not
encode how deep that app is nested.

`/sky` is what `assetBase` defaults to, so an app that uses this glob verbatim
sets nothing else. Serve it somewhere else and pass `[assetBase]`.

Regenerate the binaries with `pnpm --filter @singularity/ngx-sky run
gen:sky-data` and `gen:city-data`; both write back into `assets/sky/` and the
output is committed. They exist to regenerate, not to run at build time — the
city script in particular downloads an OSM extract.

## Attribution is a licence condition, not a courtesy

Two of the three datasets are share-alike, not public domain. **Any app that
ships these assets must put the credit somewhere a visitor can reach it** — a
note in a repository does not discharge ODbL or CC BY-SA. `ATTRIBUTION.md`
travels with the data for the full text; the visible credit is the app's job.
tt-marketing renders it in the site footer:

> Night sky from the **HYG database** (CC BY-SA 4.0) and **d3-celestial**
> (BSD-3-Clause). Skyline from **© OpenStreetMap contributors** (ODbL 1.0).

## Accessibility

The host is `aria-hidden="true"` and `pointer-events: none`: it is decoration,
it takes no focus, and it contributes no names or roles. The one thing it draws
over content is the constellation tooltip, which is a mouse/pen-only affordance
duplicating nothing — no information lives only there.

Contrast is the `.sky__read-scrim` layer's job: it sits over the sky and under
the content so the page's own text keeps its AA ratio against whatever the
canvases happen to be painting. Consumers styling over the sky should keep it.

Motion is gated on `LibMotionService.enabled()` throughout. With motion off the
sky still renders and still drags; nothing drifts, twinkles or blinks.

## Styling

Self-contained, apart from `--ui-font-family` / `--ui-font-family-display` for
the tooltip, and `:host-context(html.dark)` / `:host-context(html.light)` for
the palette — both of which any app using `@singularity/ngx-ui` already has.

One trap, and it has cost a day twice: a page that lifts its own children with
`> * { position: relative }` will match `<ngx-sky>` too and override its
`position: fixed`, dropping the backdrop into the flow. Exclude it by name:

```scss
> *:not(ngx-sky) { position: relative; z-index: 1; }
```
