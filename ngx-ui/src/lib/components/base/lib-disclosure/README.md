# Disclosure keyboard regression

`KeyboardOperation` needs trusted browser input. The installed user-event
14.6.1 keyboard behavior does not emulate Enter activation for `summary`, and
its Space behavior only clicks supported input controls. Dispatching untrusted
key events cannot invoke the browser's native summary default action. Changing
the directive to toggle on keydown would duplicate real browser activation.

`lib-disclosure.browser.ts` supplies `prepareDisclosureKeyboard`, a Storybook
test-runner `preVisit` hook. Integrate it in `.storybook/test-runner.ts`:

```ts
import { prepareDisclosureKeyboard } from '../src/lib/components/base/lib-disclosure/lib-disclosure.browser';

// At the end of the existing preVisit(page, context), after normal setup:
await prepareDisclosureKeyboard(page, context);
```

The hook only applies to `base-disclosure--keyboard-operation`, disables Jest
retries, and exposes a binding for Playwright keyboard/pointer input. The story
opts into the existing `playGate` and fails explicitly if the hook is missing;
it never silently skips keyboard assertions or substitutes a scripted click.
The shared runner's Disclosure backlog entry can be removed once wired and
verified in CI. That shared file is outside this job's ownership lane.

The play function checks two native pointer toggles, Enter opening, Space
closing, one trusted click per activation, and retained summary focus. It waits
for the actual `open` state and CSS/WAAPI animation completion between inputs,
including the fallback's delayed close. It finishes closed with keyboard focus
on the summary, preserving the existing visual baseline. No baseline is updated.

Run the existing Storybook browser suite in CI after the normal static build.
Browser execution is deliberately left to CI for fleet jobs.
