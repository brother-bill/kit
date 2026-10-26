import { Directive } from '@angular/core';

/**
 * Game-style slider for a native `<input type="range">`: a stake, a volume,
 * a speed. It stays the native control (arrow keys, Home/End, a screen
 * reader's slider semantics) and only adds the `lib-game-range` host class,
 * whose look is driven by `--lib-game-range-*` tokens and whose focus is the
 * game ring (`--lib-game-ring-*`), so it never needs a per-component focus
 * or thumb style.
 *
 * @example
 * ```html
 * <label for="stake">Stake</label>
 * <input id="stake" type="range" libGameRange min="0" max="100" [value]="stake()" />
 * ```
 */
@Directive({
    selector: 'input[type=range][libGameRange]',
    standalone: true,
    host: { class: 'lib-game-range' },
})
export class LibGameRangeDirective {}
