import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { readAuthFlowResult } from './auth-flow';

describe('readAuthFlowResult', () => {
    let router: Router;

    beforeEach(() => {
        TestBed.configureTestingModule({ providers: [provideRouter([{ path: '**', children: [] }])] });
        router = TestBed.inject(Router);
    });
    afterEach(() => TestBed.resetTestingModule());

    it('returns a valid code and removes only that parameter, replacing the history entry', async () => {
        await router.navigateByUrl('/settings?auth=linked&tab=2#security');
        const navigate = vi.spyOn(router, 'navigateByUrl');

        expect(readAuthFlowResult(router)).toBe('linked');

        expect(navigate).toHaveBeenCalledOnce();
        expect(navigate.mock.calls[0][1]).toEqual({ replaceUrl: true });
        await navigate.mock.results[0].value;
        expect(router.url).toBe('/settings?tab=2#security');
    });

    it('reads an explicit URL rather than router.url', async () => {
        const navigate = vi.spyOn(router, 'navigateByUrl');

        expect(readAuthFlowResult(router, '/budget?auth=link_required')).toBe('link_required');

        await navigate.mock.results[0].value;
        expect(router.url).toBe('/budget');
    });

    it.each([
        ['an unknown code', '/settings?auth=bogus'],
        ['a repeated parameter', '/settings?auth=linked&auth=denied'],
    ])('ignores %s and leaves the URL alone', async (_, url) => {
        await router.navigateByUrl(url);
        const navigate = vi.spyOn(router, 'navigateByUrl');

        expect(readAuthFlowResult(router)).toBeNull();

        expect(navigate).not.toHaveBeenCalled();
        expect(router.url).toBe(url);
    });

    it('returns null without navigating when the parameter is missing', async () => {
        await router.navigateByUrl('/settings?twitchLink=linked');
        const navigate = vi.spyOn(router, 'navigateByUrl');

        expect(readAuthFlowResult(router)).toBeNull();

        expect(navigate).not.toHaveBeenCalled();
        expect(router.url).toBe('/settings?twitchLink=linked');
    });
});
