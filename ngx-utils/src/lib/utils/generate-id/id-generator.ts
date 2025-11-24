/**
 * Generates a random ID suitable for use as an item identifier
 * Replaces the deprecated String.prototype.substr() method
 *
 * @param length The length of the ID to generate (default: 9)
 * @returns A random string ID
 */
export function generateId(length = 9): string {
    // Generate a random string using the crypto API if available, or Math.random as fallback
    let randomStr: string;

    if (typeof window !== 'undefined' && typeof window.crypto !== 'undefined') {
        // Use more secure crypto API if available
        const arr = new Uint8Array(length);
        window.crypto.getRandomValues(arr);
        randomStr = Array.from(arr, byte => byte.toString(16).padStart(2, '0')).join('');
    } else {
        // Fallback to Math.random
        randomStr = Math.random()
            .toString(36)
            .substring(2, 2 + length);
    }

    // Ensure the length is correct (pad if needed)
    return randomStr.padEnd(length, '0').substring(0, length);
}
