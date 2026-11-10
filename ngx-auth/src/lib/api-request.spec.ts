import { isApiRequest } from './api-request';

const PAGE = 'https://budget.example/overview';

describe('isApiRequest', () => {
    it.each([
        ['/api', '/api'],
        ['/api', '/api/'],
        ['/api', '/api/accounts?page=2'],
        ['/api', 'https://budget.example/api/accounts'],
        ['/api/', '/api/accounts'],
        ['', '/anything'],
        ['https://api.example/api', 'https://api.example/api/x'],
        ['https://api.example', 'https://api.example/x'],
    ])('base %j covers %j', (base, url) => {
        expect(isApiRequest(url, base, PAGE)).toBe(true);
    });

    it.each([
        ['/api', '/apix'],
        ['/api', '/assets/a.json'],
        ['/api', '/api/../login'],
        ['/api', 'https://other.example/api/x'],
        ['/api', '//other.example/api/x'],
        ['/api', 'http://budget.example/api/x'],
        ['https://api.example/api', 'https://api.example.evil.test/api/x'],
        ['https://api.example/api', 'https://api.example:444/api/x'],
        ['https://api.example/api', '/api/x'],
        ['https://api.example/api', 'data:text/plain,hi'],
        ['/api', 'http://[bad'],
    ])('base %j does not cover %j', (base, url) => {
        expect(isApiRequest(url, base, PAGE)).toBe(false);
    });

    describe('without a browser document (server rendering)', () => {
        it.each([undefined, '', 'about:blank'])('matches relative to relative (base %j)', page => {
            expect(isApiRequest('/api/x', '/api', page)).toBe(true);
            expect(isApiRequest('/assets/x', '/api', page)).toBe(false);
        });
        it('never matches an absolute request to a relative base', () => {
            expect(isApiRequest('https://budget.example/api/x', '/api', undefined)).toBe(false);
        });
        it('matches absolute to absolute', () => {
            expect(isApiRequest('https://api.example/api/x', 'https://api.example/api')).toBe(true);
        });
    });
});
