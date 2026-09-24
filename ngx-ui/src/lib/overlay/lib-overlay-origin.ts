import { InjectionToken } from '@angular/core';

/**
 * Provided by a container that draws the visible chrome AROUND a panel
 * trigger — {@link LibFormFieldComponent}, whose outlined box wraps the
 * control with padding and optional prefix/suffix slots.
 *
 * Panel-opening controls (lib-select, lib-autocomplete, lib-datepicker)
 * inject it optionally and anchor their overlay to `overlayOrigin()` instead
 * of their own element, so the panel lines up with the outlined border on
 * both edges rather than with the inset control. Used bare, they fall back
 * to their own host.
 *
 * Positioning stays logical (`start`/`end`), so RTL mirrors correctly. Do
 * not approximate this with a negative `offsetX` — the inset depends on the
 * prefix width and the box padding.
 */
export interface LibOverlayOrigin {
    /** The element panels should be positioned against and sized from. */
    overlayOrigin(): HTMLElement | null;
}

export const LIB_OVERLAY_ORIGIN = new InjectionToken<LibOverlayOrigin>('LIB_OVERLAY_ORIGIN');
