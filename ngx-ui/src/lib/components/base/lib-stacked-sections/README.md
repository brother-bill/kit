# Stacked sections

`[libStackedSections]`, `[libStackedSection]` and `[libStackedSectionHeader]`
are the one pattern for scrollable sections stacked vertically in a bounded
box: each section keeps room for at least one of its rows, and whichever
section no longer fits scrolls inside itself. It replaces the hand-built
floors (`min-height: 9rem`, a per-app auto-scroll directive, `display: flex
!important` against the dialog chrome) that each app used to carry.

## Usage

```html
<div libStackedSections style="block-size: 24rem">
  <section libStackedSection style="--lib-section-min-rows: 2">
    <h3 libStackedSectionHeader>Pinned</h3>
    @for (post of pinned(); track post.id) {
      <article>...</article>
    }
  </section>
  <section libStackedSection label="Open posts">
    @for (post of open(); track post.id) {
      <article>...</article>
    }
  </section>
</div>
```

Import the three directives from `@singularity/ngx-ui`. Their styles are
global, emitted by `components()` like `libDisclosure`'s; nothing to add to
the app.

- **The container must be height-bounded by its own layout**: a dialog body,
  a `block-size`, a `max-block-size`, or a flex item with `min-height: 0`. The
  directive bounds nothing itself; it only stops the stack from growing past
  that box (`min-height: 0`, `overflow: hidden`) so the sections shrink.
- **A section is `flex: 0 1 auto`**: it never grows past its content, and it
  shrinks with the others, in proportion to its content, down to its floor.
  So when the stack overflows, a short section may reach its floor too, and
  scroll what is left. A section that must stay whole sets
  `--lib-section-min-rows` to its row count (the stories' "Summary"). A child
  that is not a section (a form under a list) is a plain flex child; give it
  `flex: 0 0 auto`.
- **Rows** are the section's element children after the header. When the rows
  sit deeper (a `<ul>` inside the section), name them with
  `rowSelector="li"`; the first match outside the header is measured.
- **Keyboard**: a section is `tabindex="0"` only while it overflows, and
  handles no key of its own; arrows, Page Up/Down, Home/End and Space are the
  browser's scroll keys. The focus ring is a 2px inset `--ui-primary` outline.
- **Overscroll chains to the page by default** (a board column scrolled to its
  end keeps scrolling the page). `containOverscroll` opts a section into
  `overscroll-behavior: contain`.

## The floor variables

| Variable | Set by | Meaning |
|---|---|---|
| `--lib-section-min-rows` | you, on a section or an ancestor | rows a section always keeps room for; default `1` |
| `--lib-section-row-height` | you | row height used when nothing is measurable (an empty section); default `0px`, i.e. no floor |
| `--lib-section-header-background` | you, on a tinted surface | the surface painted behind the pinned header; default `--ui-surface`, and the dialog surface inside `lib-dialog-content` |
| `--lib-section-measured-row-height` | the directive | the first row's measured border-box height |
| `--lib-section-header-height` | the directive | the pinned header's measured border-box height |

The floor is `min-height: header + min-rows × row`, computed in CSS from
those variables, so `--lib-section-min-rows` can come from a media query or a
parent as well as the section. It is a content-box figure: the section's own
padding sits outside it. The measurement follows the first row through
re-renders (ResizeObserver on the row, re-resolved after every render); when
the list empties it is withdrawn and `--lib-section-row-height` takes over.

## The naming rule

Every section is a `role="region"` landmark and needs an accessible name
(WCAG 1.3.1, 4.1.2). Three ways, in order of precedence:

1. `label="Open posts"`: `aria-label`.
2. `labelledBy="some-id"`: `aria-labelledby` to an element elsewhere.
3. A `[libStackedSectionHeader]` child: the section is labeled by the
   header's id (assigned if the header has none), and the header stays pinned
   above the rows while they scroll (`position: sticky`).

A section with none of the three logs an error in dev mode; it is not a
silent fallback.

## The dialog-hosted form

Put the container on the dialog body itself:

```html
<h2 libDialogTitle>Fix a balance</h2>
<lib-dialog-content libStackedSections>
  <section libStackedSection label="Discrepancies">
    ...one row per account...
  </section>
  <form style="flex: 0 0 auto">...</form>
</lib-dialog-content>
<lib-dialog-actions>...</lib-dialog-actions>
```

The dialog chrome makes the body the scroll region
(`.lib-dialog__content { display: block; overflow: auto }`). With the
container on the same element, `.lib-dialog__content.lib-stacked-sections`
wins by specificity, so the list scrolls and the form stays put under it; no
`!important`, no app-side override. The dialog's `max-height` is what bounds
the stack. The pinned header is painted in the dialog's own surface color
(`--ui-surface-container-high`), set by that same rule.
