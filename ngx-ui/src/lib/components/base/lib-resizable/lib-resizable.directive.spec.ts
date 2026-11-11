import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { LibResizableDirective } from './lib-resizable.directive';
import { LIB_STORAGE, LibMemoryStorage, safeLocalStorage } from '../../../storage/lib-storage';

@Component({
    standalone: true,
    imports: [LibResizableDirective],
    template: `
        <div
            #host
            data-host
            libResizable
            [side]="side()"
            [minWidth]="minWidth()"
            [maxWidth]="maxWidth()"
            [storageKey]="storageKey()"
            [disabled]="disabled()"
            style="width: 320px;">
            content
        </div>
    `,
})
class HostComponent {
    side = signal<'left' | 'right'>('left');
    minWidth = signal(200);
    maxWidth = signal(600);
    storageKey = signal('');
    disabled = signal(false);
}

const STORAGE_KEY = 'lib-resizable-test.width';

describe('LibResizableDirective', () => {
    beforeEach(() => {
        try {
            localStorage.removeItem(STORAGE_KEY);
        } catch {
            /* ignore */
        }
    });

    afterEach(() => {
        try {
            localStorage.removeItem(STORAGE_KEY);
        } catch {
            /* ignore */
        }
    });

    it('appends a resize handle to the host element', async () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        await fixture.whenStable();

        const host = fixture.nativeElement.querySelector('[data-host]') as HTMLElement;
        const handle = host.querySelector('.lib-resize-handle');
        expect(handle).not.toBeNull();
        expect(handle?.getAttribute('role')).toBe('separator');
        expect(handle?.getAttribute('aria-orientation')).toBe('vertical');
        expect(handle?.getAttribute('tabindex')).toBe('0');
    });

    it('positions the handle on the configured side', async () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.side.set('right');
        fixture.detectChanges();
        await fixture.whenStable();

        const handle = fixture.nativeElement.querySelector('.lib-resize-handle');
        expect(handle?.classList.contains('lib-resize-handle--right')).toBe(true);
        expect(handle?.classList.contains('lib-resize-handle--left')).toBe(false);
    });

    it('restores a persisted width from localStorage on init', async () => {
        // Pre-seed a saved width.
        localStorage.setItem(STORAGE_KEY, '420');

        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.storageKey.set(STORAGE_KEY);
        fixture.detectChanges();
        await fixture.whenStable();

        const host = fixture.nativeElement.querySelector('[data-host]') as HTMLElement;
        // The directive sets `width: 420px` inline AND `flex: 0 0 420px`.
        expect(host.style.width).toBe('420px');
        expect(host.style.flex).toContain('420px');
    });

    it('clamps a persisted width to [minWidth, maxWidth]', async () => {
        // 9999 is way beyond the 600 max.
        localStorage.setItem(STORAGE_KEY, '9999');

        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.storageKey.set(STORAGE_KEY);
        fixture.componentInstance.maxWidth.set(600);
        fixture.detectChanges();
        await fixture.whenStable();

        const host = fixture.nativeElement.querySelector('[data-host]') as HTMLElement;
        expect(host.style.width).toBe('600px');
    });

    it('does not crash when the stored value is malformed', async () => {
        localStorage.setItem(STORAGE_KEY, 'not-a-number');

        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.storageKey.set(STORAGE_KEY);
        fixture.detectChanges();
        await fixture.whenStable();

        // No throw; the host width remains as authored.
        const host = fixture.nativeElement.querySelector('[data-host]') as HTMLElement;
        expect(host).toBeDefined();
    });

    it('skips creating the handle when [disabled]="true"', async () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.disabled.set(true);
        fixture.detectChanges();
        await fixture.whenStable();

        const host = fixture.nativeElement.querySelector('[data-host]') as HTMLElement;
        expect(host.querySelector('.lib-resize-handle')).toBeNull();
    });

    it('keyboard ArrowLeft/ArrowRight nudges the width and persists', async () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.storageKey.set(STORAGE_KEY);
        fixture.componentInstance.side.set('left');
        fixture.detectChanges();
        await fixture.whenStable();

        const host = fixture.nativeElement.querySelector('[data-host]') as HTMLElement;
        const handle = host.querySelector('.lib-resize-handle') as HTMLElement;

        // jsdom's getBoundingClientRect returns 0 for non-rendered elements; nudge from
        // the directive's clamp uses `current` from getBoundingClientRect so the test
        // exercises the keyboard path more than the actual delta. Either way, focus is
        // on: keydown wires up + persists. We also clamp 0 to minWidth → expect 200.

        const event = new KeyboardEvent('keydown', { key: 'ArrowRight' });
        handle.dispatchEvent(event);

        // After keydown, the width is persisted to localStorage as the clamped value.
        const persisted = localStorage.getItem(STORAGE_KEY);
        expect(persisted).not.toBeNull();
        // Persisted value is at least the minWidth.
        expect(parseInt(persisted!, 10)).toBeGreaterThanOrEqual(200);
    });

    it('restores from and persists to LIB_STORAGE when it is overridden', async () => {
        const storage = new LibMemoryStorage();
        storage.setItem(STORAGE_KEY, '420');
        TestBed.configureTestingModule({
            imports: [HostComponent],
            providers: [{ provide: LIB_STORAGE, useValue: storage }],
        });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.storageKey.set(STORAGE_KEY);
        fixture.detectChanges();
        await fixture.whenStable();

        const host = fixture.nativeElement.querySelector('[data-host]') as HTMLElement;
        expect(host.style.width).toBe('420px');

        const handle = host.querySelector('.lib-resize-handle') as HTMLElement;
        handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
        // jsdom lays nothing out: the nudge clamps up to minWidth.
        expect(storage.getItem(STORAGE_KEY)).toBe('200');
        expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    });

    it('resizes for the session when reading localStorage throws', async () => {
        const blocked = Object.defineProperty({}, 'localStorage', {
            get() {
                throw new DOMException('The operation is insecure.', 'SecurityError');
            },
        }) as Window;
        TestBed.configureTestingModule({
            imports: [HostComponent],
            providers: [{ provide: LIB_STORAGE, useValue: safeLocalStorage(blocked) }],
        });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.storageKey.set(STORAGE_KEY);
        fixture.detectChanges();
        await fixture.whenStable();

        const host = fixture.nativeElement.querySelector('[data-host]') as HTMLElement;
        const handle = host.querySelector('.lib-resize-handle') as HTMLElement;
        // A listener's throw does not escape dispatchEvent; it reaches window.onerror.
        const errors: unknown[] = [];
        const onError = (event: ErrorEvent) => errors.push(event.error);
        window.addEventListener('error', onError);
        try {
            handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
        } finally {
            window.removeEventListener('error', onError);
        }

        expect(errors).toEqual([]);
        expect(host.style.width).toBe('200px');
        expect(handle.getAttribute('aria-valuenow')).toBe('200');
    });

    it('names the handle through the lib strings, and follows a language change (audit LIB-29)', async () => {
        TestBed.configureTestingModule({ imports: [HostComponent, TranslateModule.forRoot()] });
        const translate = TestBed.inject(TranslateService);
        translate.setTranslation('en', {});
        translate.setTranslation('es', { a11y: { resize_panel: 'Cambiar tamaño del panel' } });
        translate.use('en');
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        await fixture.whenStable();

        const handle = fixture.nativeElement.querySelector('.lib-resize-handle') as HTMLElement;
        // The English catalogue lacks the key: the lib's default, not the key.
        expect(handle.getAttribute('aria-label')).toBe('Resize panel');

        translate.use('es');
        expect(handle.getAttribute('aria-label')).toBe('Cambiar tamaño del panel');
    });
});
