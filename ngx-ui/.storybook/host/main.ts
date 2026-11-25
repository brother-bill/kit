// Storybook host entry.
//
// This file is NOT a real application bootstrap. Storybook injects its own
// preview bootstrap; this entry exists only so the library can expose a
// `@angular-devkit/build-angular:browser` target (`ngx-ui:storybook-host`)
// for the `storybook` / `build-storybook` architect targets to reference via
// `browserTarget`. @storybook/angular 10 requires a browserTarget whenever
// `@angular-devkit/build-angular` is resolvable (which it is under pnpm), so a
// library with no app build target hits AngularLegacyBuildOptionsError without
// this. See libs/kit/ngx-ui/.storybook/main.ts for the rationale.
export {};
