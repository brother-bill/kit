import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, URL } from 'node:url';
import ts from 'typescript';

const packageRoot = fileURLToPath(new URL('../', import.meta.url));
const workspaceRoot = resolve(packageRoot, '../..');
const entryPath = resolve(packageRoot, 'src/index.ts');
const outputRoot = resolve(workspaceRoot, 'dist/libs/ngx-utils');
const declarationPath = resolve(outputRoot, 'types/singularity-ngx-utils.d.ts');
const runtimePath = resolve(outputRoot, 'fesm2022/singularity-ngx-utils.mjs');
const dependencies = {
    '@singularity/contracts/analytics-events': resolve(workspaceRoot, 'libs/contracts/dist/src/analytics-events.d.ts'),
    '@singularity/contracts/angular': resolve(workspaceRoot, 'libs/contracts/generated/angular/dist/types/singularity-contracts.d.ts'),
    '@singularity/ngx-auth': resolve(workspaceRoot, 'dist/libs/ngx-auth/types/singularity-ngx-auth.d.ts'),
    '@singularity/ngx-ui': resolve(workspaceRoot, 'dist/libs/ngx-ui/types/singularity-ngx-ui.d.ts'),
};

function readConfig(name) {
    const parsed = ts.getParsedCommandLineOfConfigFile(resolve(packageRoot, name), {}, {
        ...ts.sys,
        onUnRecoverableConfigFileDiagnostic: diagnostic => assert.fail(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')),
    });
    assert.ok(parsed);
    assert.equal(parsed.errors.length, 0);
    return parsed;
}

function assertNoDiagnostics(program) {
    const diagnostics = ts.getPreEmitDiagnostics(program);
    assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, ts.createCompilerHost(program.getCompilerOptions())));
}

test('development source aliases reproduce the package root boundary', () => {
    const config = readConfig('tsconfig.lib.json');
    for (const name of ['@singularity/contracts/angular', '@singularity/ngx-auth']) {
        const resolved = ts.resolveModuleName(name, entryPath, config.options, ts.sys).resolvedModule;
        assert.ok(resolved?.resolvedFileName.endsWith('/index.ts'));
    }
    // ng-packagr replaces the workspace rootDir with the entry point's src directory.
    // Plain TypeScript exposes TS6059 instead of crashing on Angular's shim reference.
    const program = ts.createProgram([entryPath], { ...config.options, rootDir: resolve(packageRoot, 'src'), noEmit: true });
    const diagnostics = ts.getPreEmitDiagnostics(program);
    assert.ok(diagnostics.some(diagnostic => diagnostic.code === 6059
        && ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n').includes('libs/contracts/generated/angular/index.ts')));
});

for (const name of ['tsconfig.build.json', 'tsconfig.lib.prod.json']) {
    test(`${name} keeps dependency source and test setup out of the package program`, () => {
        const config = readConfig(name);
        assert.ok(!config.fileNames.some(file => /(?:test-setup|\.spec|\.test)\.ts$/.test(file)));
        for (const [specifier, expected] of Object.entries(dependencies)) {
            assert.equal(ts.resolveModuleName(specifier, entryPath, config.options, ts.sys).resolvedModule?.resolvedFileName, expected);
        }
        const program = ts.createProgram(config.fileNames, { ...config.options, rootDir: resolve(packageRoot, 'src'), noEmit: true });
        assertNoDiagnostics(program);
        const files = program.getSourceFiles();
        assert.ok(files.every(file => file.isDeclarationFile || file.fileName.startsWith(`${resolve(packageRoot, 'src')}/`)));
        assert.ok(!files.some(file => /vitest|test-setup/.test(file.fileName)));
        for (const name of ['@singularity/contracts/analytics-events', '@singularity/contracts/angular', '@singularity/ngx-auth']) {
            assert.ok(program.getSourceFile(dependencies[name]), `${name} declarations must enter the program`);
        }
    });
}

test('public declarations preserve every source export and typecheck for consumers', () => {
    const config = readConfig('tsconfig.build.json');
    const program = ts.createProgram([entryPath, declarationPath], { ...config.options, noEmit: true });
    assertNoDiagnostics(program);
    const checker = program.getTypeChecker();
    const exportedNames = file => checker.getExportsOfModule(checker.getSymbolAtLocation(program.getSourceFile(file))).map(symbol => symbol.name).sort();
    assert.deepEqual(exportedNames(declarationPath), exportedNames(entryPath));
    const declaration = readFileSync(declarationPath, 'utf8');
    assert.ok(declaration.includes("'@singularity/contracts/angular'"));
    assert.ok(declaration.includes("'@singularity/contracts/analytics-events'"));
    assert.ok(!/libs\/|\.\.\/|vitest|test-setup/.test(declaration));

    // No workspace source aliases for the virtual consumer: only built package declarations.
    const consumerPath = resolve(packageRoot, 'scripts/packaging-consumer.ts');
    // Dist is outside this package's pnpm node_modules; model installed consumer peers.
    const manifest = JSON.parse(readFileSync(resolve(packageRoot, 'package.json'), 'utf8'));
    const peers = Object.fromEntries(Object.keys(manifest.peerDependencies).filter(name => !name.startsWith('@singularity/')).map(name => {
        const resolved = ts.resolveModuleName(name, entryPath, { ...config.options, paths: {} }, ts.sys).resolvedModule;
        assert.ok(resolved, `${name} must have installed declarations`);
        return [name, resolved.resolvedFileName];
    }));
    const options = { ...config.options, skipLibCheck: false, skipDefaultLibCheck: false, paths: Object.fromEntries(Object.entries({ ...peers, ...dependencies, '@singularity/ngx-utils': declarationPath }).map(([name, file]) => [name, [file]])), noEmit: true };
    const host = ts.createCompilerHost(options);
    const getSourceFile = host.getSourceFile.bind(host);
    host.getSourceFile = (fileName, languageVersion, onError, shouldCreateNewSourceFile) =>
        fileName === consumerPath
            ? ts.createSourceFile(fileName, "export * from '@singularity/ngx-utils';\nimport { PosthogService, type ClientFunnelEvent } from '@singularity/ngx-utils';\ndeclare const analytics: PosthogService;\nconst event: ClientFunnelEvent = 'bank_link_started';\nanalytics.capture(event, { provider: 'plaid' });\n// @ts-expect-error Server events cannot be captured by the client.\nanalytics.capture('signup_completed', { origin_host: 'example.com' });\n// @ts-expect-error Event properties remain constrained.\nanalytics.capture(event, { provider: 'unknown' });", languageVersion)
            : getSourceFile(fileName, languageVersion, onError, shouldCreateNewSourceFile);
    assertNoDiagnostics(ts.createProgram([consumerPath], options, host));
});

test('production runtime keeps workspace dependencies external and Angular compilation partial', () => {
    const runtime = readFileSync(runtimePath, 'utf8');
    const source = ts.createSourceFile(runtimePath, runtime, ts.ScriptTarget.ES2022, true, ts.ScriptKind.JS);
    const imports = source.statements.filter(ts.isImportDeclaration).map(statement => statement.moduleSpecifier.text);
    for (const specifier of ['@singularity/contracts/analytics-events', '@singularity/contracts/angular', '@singularity/ngx-auth']) assert.ok(imports.includes(specifier));
    assert.ok(!imports.includes('@singularity/contracts'), 'The contracts root must not enter the runtime');
    assert.ok(!/\b(?:zod|zodios|\w+Schema)\b/.test(runtime), 'Contract schemas must not be bundled');
    assert.ok(imports.every(specifier => !specifier.startsWith('.') && !specifier.includes('/libs/') && !specifier.includes('/dist/')));
    assert.ok(!/class (?:AuthService|FinancialService|FeatureFlagsService)\b/.test(runtime), 'Dependency implementations must not be bundled');
    for (const service of ['FlagsService', 'TranslationService', 'SseManager', 'ThemeService']) {
        assert.ok(new RegExp(`ɵɵngDeclareFactory\\(\\{[^\\n]*type: ${service}[, }]`).test(runtime));
        assert.ok(new RegExp(`ɵɵngDeclareInjectable\\(\\{[^\\n]*type: ${service}[, }]`).test(runtime));
    }
    assert.ok(!/ɵɵdefine(?:Injectable|NgModule|Component|Pipe)\(/.test(runtime));
    assert.ok(!/vitest|test-setup/.test(runtime));
    const manifest = JSON.parse(readFileSync(resolve(outputRoot, 'package.json'), 'utf8'));
    assert.equal(manifest.exports['.'].types, './types/singularity-ngx-utils.d.ts');
    for (const name of ['@singularity/contracts', '@singularity/ngx-auth']) assert.ok(manifest.peerDependencies[name]);
});
