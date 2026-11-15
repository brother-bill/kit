/**
 * A description written the way a YAML literal block (`|`) reads: the
 * template's common indentation is removed, its line breaks are kept, and it
 * ends with one newline. So
 *
 *     description: doc`
 *         Savings: net contribution since start_amount.
 *         Debt: principal remaining.
 *     `,
 *
 * is byte-for-byte the string `description: |` gave in the YAML, and the
 * generated clients' doc comments do not change when a schema moves to zod.
 * A one-line description is a plain string.
 */
export function doc(strings: TemplateStringsArray, ...values: unknown[]): string {
    const raw = strings.reduce((text, part, i) => text + part + (i < values.length ? String(values[i]) : ''), '');
    const lines = raw.split('\n');
    if (lines[0]?.trim() === '') lines.shift();
    if (lines.length > 0 && lines[lines.length - 1]?.trim() === '') lines.pop();
    const indent = Math.min(...lines.filter(line => line.trim() !== '').map(line => /^ */.exec(line)?.[0].length ?? 0));
    return `${lines.map(line => line.slice(indent).trimEnd()).join('\n')}\n`;
}
