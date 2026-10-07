# ngx-auth

Shared Angular authentication services, guards, configuration and interceptor.

From the repository root, build the library and its workspace prerequisites:

```bash
pnpm run build:ngx-auth
```

Turbo's dependency graph builds contracts (including the Angular SDK) and
ngx-ui before ngx-auth. ngx-ui supplies API availability state for auth recovery
and is declared as both a workspace peer and a development build prerequisite.

Only library packaging uses `tsconfig.build.json` and emitted dependency
declarations: `libs/contracts/dist/src/*.d.ts`,
`libs/contracts/generated/angular/dist/types/singularity-contracts.d.ts` and
`dist/libs/ngx-ui/types/singularity-ngx-ui.d.ts`. These outputs must exist before
running Angular directly. No SDK regeneration is needed.

After building prerequisites, from `libs/ngx-auth`:

```bash
pnpm run build
pnpm exec ng build ngx-auth --configuration=development
pnpm run test
pnpm run test:watch
pnpm run test:coverage
```

Production packaging uses partial Angular compilation and disables declaration
maps. Both configurations write to `dist/libs/ngx-auth`. Contracts remain a
workspace peer dependency and the Angular SDK remains external to the package.

Application, editor and unit-test checks continue resolving workspace source
through `tsconfig.lib.json` / `tsconfig.spec.json`; they do not require the packaged
Angular SDK or ngx-ui outputs. Run `pnpm exec eslint .` and typecheck each of
`tsconfig.lib.json`, `tsconfig.build.json`, `tsconfig.lib.prod.json` and
`tsconfig.spec.json` with `pnpm exec tsc --noEmit -p <config>`.
