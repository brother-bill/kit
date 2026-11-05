import {
    ChangeDetectionStrategy,
    Component,
    Directive,
    InjectionToken,
    ViewEncapsulation,
    booleanAttribute,
    computed,
    effect,
    inject,
    input,
    output,
    signal,
} from '@angular/core';
import { NgControl, type ControlValueAccessor } from '@angular/forms';

/** Contract a {@link LibChoiceCardComponent} uses to talk to its group. */
export interface LibChoiceCardGroup {
    /** The native radios' shared `name`: one per group, so they form one radio group. */
    readonly name: () => string;
    readonly disabled: () => boolean;
    isSelected(value: unknown): boolean;
    select(value: unknown): void;
    touched(): void;
}

export const LIB_CHOICE_CARD_GROUP = new InjectionToken<LibChoiceCardGroup>(
    'LIB_CHOICE_CARD_GROUP',
);

let nextGroupId = 0;
let nextCardId = 0;

/**
 * A single choice made from a few large, illustrated cards: "Savings" or
 * "Debt payoff", a plan tier, a layout. The pick is one value, like a select
 * or a segmented control, but each option needs room to show what it means.
 *
 * ## Semantics
 *
 * Every card wraps a real `<input type="radio">`, and the group shares one
 * generated `name`. The browser does the radio group itself: one tab stop
 * (the checked card, or the first), arrow keys move the choice and wrap,
 * RTL-aware, disabled cards are skipped, and a screen reader says
 * "radio button, 1 of 2, checked". The host is `role="radiogroup"` and
 * needs a name: `aria-label` or `aria-labelledby`.
 *
 * Inside a card, `[libChoiceCardTitle]` names the radio and
 * `[libChoiceCardDescription]` describes it. `[libChoiceCardArt]` is
 * decoration and is hidden from assistive technology.
 *
 * ## Animated art
 *
 * The card plays its art while it is hovered or holds keyboard focus
 * (`:focus-visible`), and holds it still otherwise: it sets
 * `--lib-choice-card-play-state` to `running` then, `paused` at rest. Give
 * the art's animations
 * `animation-play-state: var(--lib-choice-card-play-state, paused)` and
 * `animation-iteration-count: var(--ui-motion-loops)`; the motion tokens
 * then stop them for a user who asked for reduced motion, at any scope.
 * Draw the art's resting pose in its base styles, and make each animation's
 * first keyframe that same pose: a card that is not playing takes the art's
 * animations off (`animation-name: none`), so it returns to rest rather than
 * freezing wherever the pointer left it, and a reduced-motion card shows the
 * first keyframe.
 *
 * Keyboard focus plays it so a keyboard or switch user sees what a mouse user
 * sees; on a touch screen a tap hovers the card. Focus without the keyboard
 * does not: a dialog that focuses its first card as it opens from a click
 * would otherwise loop that card's art at someone who never pointed at it.
 *
 * @example
 * ```html
 * <lib-choice-card-group [(ngModel)]="kind" name="kind" aria-label="Goal kind">
 *   <lib-choice-card value="savings">
 *     <svg libChoiceCardArt viewBox="0 0 48 48">…</svg>
 *     <span libChoiceCardTitle>Savings</span>
 *     <span libChoiceCardDescription>Set money aside for something.</span>
 *   </lib-choice-card>
 *   <lib-choice-card value="debt_payoff">…</lib-choice-card>
 * </lib-choice-card-group>
 * ```
 */
@Component({
    selector: 'lib-choice-card-group',
    standalone: true,
    exportAs: 'libChoiceCardGroup',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `<ng-content />`,
    styleUrl: './lib-choice-card.component.scss',
    host: {
        class: 'lib-choice-card-group',
        role: 'radiogroup',
        '[attr.aria-label]': 'ariaLabel() || null',
        '[attr.aria-labelledby]': 'ariaLabelledby() || null',
        '[attr.aria-disabled]': 'disabled() || null',
    },
    providers: [{ provide: LIB_CHOICE_CARD_GROUP, useExisting: LibChoiceCardGroupComponent }],
})
export class LibChoiceCardGroupComponent implements ControlValueAccessor, LibChoiceCardGroup {
    private readonly ngControl = inject(NgControl, { optional: true, self: true });
    private readonly generatedName = `lib-choice-card-group-${nextGroupId++}`;

    /** Selected value for non-form usage. Ignored when a form control is bound. */
    // eslint-disable-next-line @angular-eslint/no-input-rename -- matches lib-button-toggle-group
    readonly valueInput = input<unknown>(undefined, { alias: 'value' });
    readonly ariaLabel = input<string>('', { alias: 'aria-label' });
    readonly ariaLabelledby = input<string>('', { alias: 'aria-labelledby' });
    /** Disables every card (non-form usage; a form control's own state wins). */
    // eslint-disable-next-line @angular-eslint/no-input-rename -- established public binding name
    readonly disabledInput = input(false, { transform: booleanAttribute, alias: 'disabled' });

    readonly valueChange = output<unknown>();

    /** The currently selected value (drives each card's checked state). */
    readonly value = signal<unknown>(null);

    private readonly formDisabled = signal(false);
    readonly disabled = computed(() => this.formDisabled() || this.disabledInput());
    readonly name = (): string => this.generatedName;

    protected onChange: (value: unknown) => void = () => {
        // no-op until registerOnChange
    };
    protected onTouched: () => void = () => {
        // no-op until registerOnTouched
    };

    constructor() {
        if (this.ngControl) {
            this.ngControl.valueAccessor = this;
        } else {
            effect(() => this.value.set(this.valueInput()));
        }
    }

    isSelected(value: unknown): boolean {
        return this.value() === value;
    }

    select(value: unknown): void {
        if (this.value() === value) return;
        this.value.set(value);
        this.onChange(value);
        this.valueChange.emit(value);
    }

    touched(): void {
        this.onTouched();
    }

    writeValue(value: unknown): void {
        this.value.set(value);
    }
    registerOnChange(fn: (value: unknown) => void): void {
        this.onChange = fn;
    }
    registerOnTouched(fn: () => void): void {
        this.onTouched = fn;
    }
    setDisabledState(isDisabled: boolean): void {
        this.formDisabled.set(isDisabled);
    }
}

/** The card's illustration. Decorative: hidden from assistive technology. */
@Directive({
    selector: '[libChoiceCardArt]',
    standalone: true,
    host: { class: 'lib-choice-card__art', 'aria-hidden': 'true' },
})
export class LibChoiceCardArtDirective {}

/** The card's name: it labels the radio. */
@Directive({
    selector: '[libChoiceCardTitle]',
    standalone: true,
    host: { class: 'lib-choice-card__title' },
})
export class LibChoiceCardTitleDirective {}

/** One line on what the choice means: it describes the radio. */
@Directive({
    selector: '[libChoiceCardDescription]',
    standalone: true,
    host: { class: 'lib-choice-card__description' },
})
export class LibChoiceCardDescriptionDirective {}

/** One option in a {@link LibChoiceCardGroupComponent}. */
@Component({
    selector: 'lib-choice-card',
    standalone: true,
    exportAs: 'libChoiceCard',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <label class="lib-choice-card__surface">
            <input
                type="radio"
                class="lib-choice-card__input"
                [id]="inputId"
                [name]="group.name()"
                [checked]="selected()"
                [disabled]="isDisabled()"
                [attr.aria-labelledby]="titleId"
                [attr.aria-describedby]="descriptionId"
                (change)="select()"
                (blur)="group.touched()" />
            <span class="lib-choice-card__media">
                <ng-content select="[libChoiceCardArt]" />
            </span>
            <span class="lib-choice-card__text">
                <span class="lib-choice-card__title-slot" [id]="titleId">
                    <ng-content select="[libChoiceCardTitle]" />
                </span>
                <span class="lib-choice-card__description-slot" [id]="descriptionId">
                    <ng-content select="[libChoiceCardDescription]" />
                </span>
                <ng-content />
            </span>
            <span class="lib-choice-card__indicator" aria-hidden="true">
                <svg viewBox="0 0 24 24" focusable="false">
                    <path d="M6.5 12.5l3.5 3.5 7.5-8" />
                </svg>
            </span>
        </label>
    `,
    host: {
        class: 'lib-choice-card',
        '[class.is-selected]': 'selected()',
        '[class.is-disabled]': 'isDisabled()',
    },
})
export class LibChoiceCardComponent {
    protected readonly group = inject(LIB_CHOICE_CARD_GROUP);
    private readonly id = `lib-choice-card-${nextCardId++}`;

    protected readonly inputId = `${this.id}-input`;
    protected readonly titleId = `${this.id}-title`;
    protected readonly descriptionId = `${this.id}-description`;

    readonly value = input<unknown>();
    readonly disabled = input(false, { transform: booleanAttribute });

    protected readonly selected = computed(() => this.group.isSelected(this.value()));
    protected readonly isDisabled = computed(() => this.disabled() || this.group.disabled());

    protected select(): void {
        if (!this.isDisabled()) this.group.select(this.value());
    }
}

/** Everything a template needs to use choice cards. */
export const LIB_CHOICE_CARD = [
    LibChoiceCardGroupComponent,
    LibChoiceCardComponent,
    LibChoiceCardArtDirective,
    LibChoiceCardTitleDirective,
    LibChoiceCardDescriptionDirective,
] as const;
