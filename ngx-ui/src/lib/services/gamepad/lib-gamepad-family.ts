import type { LibGamepadDeviceFamily } from './lib-gamepad.types';

/** First-party USB vendor IDs: the one part of `Gamepad.id` that does not depend on the driver. */
const VENDOR_FAMILIES: ReadonlyMap<number, LibGamepadDeviceFamily> = new Map([
    [0x045e, 'xbox'], // Microsoft
    [0x054c, 'playstation'], // Sony
    [0x057e, 'nintendo'], // Nintendo
]);

/**
 * Names, for a browser that reports no vendor (Safari) and for licensed
 * third-party pads ("PowerA Xbox Series Controller", "HORI Pad for Nintendo
 * Switch"). First match wins.
 */
const NAME_FAMILIES: readonly (readonly [RegExp, LibGamepadDeviceFamily])[] = [
    [/xbox|xinput|microsoft/, 'xbox'],
    [/dualsense|dualshock|playstation|\bps[345]\b|sony/, 'playstation'],
    [/nintendo|switch|joy-?con|pro controller/, 'nintendo'],
];

/**
 * Which family of pad a `Gamepad.id` names, for picking button glyphs.
 *
 * Each browser spells the id its own way:
 * - Chromium: `DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)`,
 *   and `Xbox 360 Controller (XInput STANDARD GAMEPAD)` for every XInput pad.
 * - Firefox: `54c-ce6-DualSense Wireless Controller` (hex, leading zeros dropped).
 * - Safari: the product name alone.
 *
 * The vendor wins when there is one; otherwise the name decides; anything
 * else is `generic`.
 */
export function libGamepadDeviceFamily(id: string): LibGamepadDeviceFamily {
    const vendor = parseVendor(id);
    const byVendor = vendor === null ? undefined : VENDOR_FAMILIES.get(vendor);
    if (byVendor) return byVendor;
    const name = id.toLowerCase();
    for (const [pattern, family] of NAME_FAMILIES) {
        if (pattern.test(name)) return family;
    }
    return 'generic';
}

function parseVendor(id: string): number | null {
    const match = /vendor:\s*([0-9a-f]{1,4})\b/i.exec(id) ?? /^([0-9a-f]{1,4})-[0-9a-f]{1,4}-/i.exec(id);
    return match ? parseInt(match[1], 16) : null;
}
