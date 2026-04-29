import { describe, it, expect } from 'vitest';
import { tableRules } from './table.rule';

function makeTable(html: string): HTMLTableElement {
    const wrap = document.createElement('div');
    wrap.innerHTML = html;
    return wrap.firstElementChild as HTMLTableElement;
}

describe('tableRules', () => {
    const headersRule = tableRules.find(r => r.name === 'table-headers')!;
    const captionRule = tableRules.find(r => r.name === 'table-caption')!;

    it('table-headers flags a table without <th>', () => {
        const t = makeTable(
            `<table><tr><td>A</td></tr></table>`,
        );
        const result = headersRule.validate(t);
        expect(result?.severity).toBe('error');
    });

    it('table-headers passes when <th> is present', () => {
        const t = makeTable(
            `<table><tr><th>H</th></tr><tr><td>A</td></tr></table>`,
        );
        expect(headersRule.validate(t)).toBeNull();
    });

    it('table-caption warns when caption + aria-label are missing', () => {
        const t = makeTable(`<table><tr><th>H</th></tr></table>`);
        const result = captionRule.validate(t);
        expect(result?.severity).toBe('warning');
    });

    it('table-caption passes when <caption> is present', () => {
        const t = makeTable(`<table><caption>Data</caption><tr><th>H</th></tr></table>`);
        expect(captionRule.validate(t)).toBeNull();
    });
});
