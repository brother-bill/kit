// node --test libs/kit/eslint-config/rules.test.mjs (pnpm run test:eslint-plugin)
import { describe, it } from 'node:test';
import { RuleTester } from 'eslint';
import angular from 'angular-eslint';
import iconButtonLabel from './rules/icon-button-label.mjs';
import preferLibBtn from './rules/prefer-lib-btn.mjs';
import preferLibFormControl from './rules/prefer-lib-form-control.mjs';

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const tester = new RuleTester({ languageOptions: { parser: angular.templateParser } });
const file = 'component.html';

tester.run('prefer-lib-btn', preferLibBtn, {
    valid: [
        { filename: file, code: '<button libBtn type="button">Save</button>' },
        {
            filename: file,
            code: '<button libBtn="secondary" appearance="outlined">Cancel</button>',
        },
        { filename: file, code: '<button libGameBtn>Start</button>' },
        { filename: file, code: '<button [libPillSelectTrigger]="panel">Sort</button>' },
        { filename: file, code: '<button libAlertAction type="button">Review</button>' },
        { filename: file, code: '<button [libInputClear]="control" aria-label="Clear"></button>' },
        {
            filename: file,
            code: '<button appButton>Go</button>',
            options: [{ allow: ['appButton'] }],
        },
        // Not a button.
        { filename: file, code: '<a href="/x">Link</a>' },
    ],
    invalid: [
        {
            filename: file,
            code: '<button type="button" class="my-btn">Save</button>',
            errors: [{ messageId: 'rawButton' }],
        },
        // Behaviour-only directives do not style the button.
        {
            filename: file,
            code: '<button libTooltip="Close" libDialogClose>Close</button>',
            errors: [{ messageId: 'rawButton' }],
        },
        {
            filename: file,
            code: '@if (open) { <button (click)="close()">Close</button> }',
            errors: [{ messageId: 'rawButton' }],
        },
    ],
});

tester.run('icon-button-label', iconButtonLabel, {
    valid: [
        { filename: file, code: '<button libBtn>Save</button>' },
        { filename: file, code: '<button libBtn>{{ label }}</button>' },
        {
            filename: file,
            code: '<button libBtn appearance="icon" aria-label="Close"><lib-icon name="close" /></button>',
        },
        {
            filename: file,
            code: `<button libBtn appearance="icon" [attr.aria-label]="'close' | translate"><lib-icon name="close" /></button>`,
        },
        {
            filename: file,
            code: '<button libBtn appearance="icon" [libTooltip]="tip"><lib-icon name="close" /></button>',
        },
        {
            filename: file,
            code: '<button libBtn appearance="icon" aria-labelledby="t"><lib-icon name="close" /></button>',
        },
        { filename: file, code: '<button title="Close"><lib-icon name="close" /></button>' },
        // ngx-ui's drag handle names itself.
        {
            filename: file,
            code: '<button libGameBtn libGameDragHandle type="button"><lib-icon name="drag_indicator" /></button>',
        },
        // Visually hidden text names it.
        {
            filename: file,
            code: '<button libBtn><lib-icon name="close" /><span class="sr-only">Close</span></button>',
        },
        {
            filename: file,
            code: '<button libBtn><lib-icon name="close" ariaLabel="Close" /></button>',
        },
        { filename: file, code: '<button libBtn><img src="x.png" alt="Close" /></button>' },
        // Content the rule cannot read is assumed to name it.
        { filename: file, code: '<button libBtn><ng-content /></button>' },
        { filename: file, code: '<button libBtn><app-avatar [user]="u" /></button>' },
        { filename: file, code: '<button libBtn [innerHTML]="html"></button>' },
        {
            filename: file,
            code: '<button libBtn><lib-icon name="a" />@if (x) { Open } @else { Close }</button>',
        },
        // Empty elements are elements-content's job.
        { filename: file, code: '<button libBtn></button>' },
        // A plain anchor is not a button.
        { filename: file, code: '<a href="/x"><lib-icon name="home" /></a>' },
    ],
    invalid: [
        {
            filename: file,
            code: '<button libBtn appearance="icon" type="button"><lib-icon name="close" /></button>',
            errors: [{ messageId: 'missingName' }],
        },
        // A tooltip is only a name through libBtn appearance="icon".
        {
            filename: file,
            code: '<button libTooltip="Close"><lib-icon name="close" /></button>',
            errors: [{ messageId: 'missingName' }],
        },
        {
            filename: file,
            code: '<button libBtn appearance="fab" libTooltip="Add"><lib-icon name="add" /></button>',
            errors: [{ messageId: 'missingName' }],
        },
        {
            filename: file,
            code: '<button><svg viewBox="0 0 1 1"><path d="M0 0" /></svg></button>',
            errors: [{ messageId: 'missingName' }],
        },
        {
            filename: file,
            code: '<button libBtn><span aria-hidden="true">×</span></button>',
            errors: [{ messageId: 'missingName' }],
        },
        {
            filename: file,
            code: '<button libBtn><img src="x.png" alt="" /></button>',
            errors: [{ messageId: 'missingName' }],
        },
        {
            filename: file,
            code: '<a libBtn appearance="icon" href="/x"><lib-icon name="home" /></a>',
            errors: [{ messageId: 'missingName' }],
        },
        {
            filename: file,
            code: '@for (a of list; track a) { <button libBtn><lib-icon [name]="a" /></button> }',
            errors: [{ messageId: 'missingName' }],
        },
    ],
});

tester.run('prefer-lib-form-control', preferLibFormControl, {
    valid: [
        { filename: file, code: '<input libInput formControlName="name" />' },
        { filename: file, code: '<input libInput type="email" />' },
        { filename: file, code: '<textarea libInput></textarea>' },
        { filename: file, code: '<input [libDatepicker]="picker" />' },
        { filename: file, code: '<input libInput [libAutocomplete]="auto" />' },
        {
            filename: file,
            code: '<lib-select [(ngModel)]="v"><lib-option value="a">A</lib-option></lib-select>',
        },
        { filename: file, code: '<input type="radio" name="r" />' },
        { filename: file, code: '<input type="range" />' },
        { filename: file, code: '<input type="file" />' },
        { filename: file, code: '<input type="hidden" />' },
        { filename: file, code: '<input type="color" />' },
        { filename: file, code: '<input type="submit" value="Go" />' },
        {
            filename: file,
            code: '<select appSelect></select>',
            options: [{ allow: ['appSelect'] }],
        },
    ],
    invalid: [
        {
            filename: file,
            code: '<select><option>A</option></select>',
            errors: [{ messageId: 'rawSelect' }],
        },
        { filename: file, code: '<input />', errors: [{ messageId: 'rawTextControl' }] },
        {
            filename: file,
            code: '<input type="email" />',
            errors: [{ messageId: 'rawTextControl' }],
        },
        {
            filename: file,
            code: '<input type="Number" />',
            errors: [{ messageId: 'rawTextControl' }],
        },
        {
            filename: file,
            code: '<input type="date" />',
            errors: [{ messageId: 'rawTextControl' }],
        },
        {
            filename: file,
            code: `<input [type]="show ? 'text' : 'password'" />`,
            errors: [{ messageId: 'rawTextControl' }],
        },
        {
            filename: file,
            code: '<textarea></textarea>',
            errors: [{ messageId: 'rawTextControl' }],
        },
        {
            filename: file,
            code: '<input type="checkbox" />',
            errors: [{ messageId: 'rawCheckbox' }],
        },
        // libInput does not make a checkbox a lib-checkbox.
        {
            filename: file,
            code: '<input libInput type="checkbox" />',
            errors: [{ messageId: 'rawCheckbox' }],
        },
    ],
});
