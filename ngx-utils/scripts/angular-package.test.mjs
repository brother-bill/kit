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
    const resolved = ts.resolveModuleName('@singularity/contracts/analytics-events', entryPath, config.options, ts.sys).resolvedModule;
    assert.equal(resolved?.resolvedFileName, resolve(workspaceRoot, 'libs/contracts/src/analytics-events.ts'));
    // ng-packagr replaces the workspace rootDir with the entry point's src directory.
    // Plain TypeScript exposes TS6059 instead of crashing on Angular's shim reference.
    const program = ts.createProgram([entryPath], { ...config.options, rootDir: resolve(packageRoot, 'src'), noEmit: true });
    const diagnostics = ts.getPreEmitDiagnostics(program);
    assert.ok(diagnostics.some(diagnostic => diagnostic.code === 6059
        && ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n').includes('libs/contracts/src/analytics-events.ts')));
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
        assert.ok(program.getSourceFile(dependencies['@singularity/contracts/analytics-events']), 'analytics-events declarations must enter the program');
        assert.ok(!files.some(file => file.fileName.includes('/ngx-auth/')), 'ngx-utils must not compile against ngx-auth');
        assert.ok(!files.some(file => file.fileName.includes('/ngx-ui/')), 'ngx-utils must not compile against ngx-ui');
        assert.ok(!program.getSourceFile(dependencies['@singularity/contracts/angular']), 'ngx-utils must not compile against the generated Angular client');
    });
}

// Audit LIB-03: an SSE client (the only reason for an ngx-auth peer), an id
// generator and a feature-flag reader that no app used. They stay gone, so the
// barrel does not again look like the sanctioned way to do any of them. A
// frontend that first needs a runtime flag re-adds a GET /flags reader (and this
// test's expectations) deliberately. MoneyPipe came back deliberately (audit
// TTB-08) as a thin pipe over format/money, so templates share one formatter.
test('the public barrel exports none of the removed helpers and reaches neither ngx-auth nor the Angular client', () => {
    const config = readConfig('tsconfig.lib.json');
    const program = ts.createProgram([entryPath], { ...config.options, noEmit: true });
    const checker = program.getTypeChecker();
    const exported = checker.getExportsOfModule(checker.getSymbolAtLocation(program.getSourceFile(entryPath))).map(symbol => symbol.name);
    for (const name of ['SseConnection', 'SseManager', 'SseConfig', 'SseEvent', 'SseStatus', 'generateId', 'FlagsService', 'FlagsStatus']) {
        assert.ok(!exported.includes(name), `${name} is exported again`);
    }
    // Audit CT-02: the one sanctioned SSE client is the cookie-based resumableEventSource.
    for (const name of ['formatMoney', 'formatMoneyIn', 'MoneyPipe', 'ThemeService', 'resumableEventSource']) assert.ok(exported.includes(name), `${name} is missing`);
    assert.ok(!program.getSourceFiles().some(file => file.fileName.includes('/libs/ngx-auth/')), 'ngx-utils source must not reach ngx-auth');
    // Audit LIB-14: ngx-ui depends on ngx-utils (its banners render these
    // services), so ngx-utils reaching ngx-ui back would be a package cycle.
    assert.ok(!program.getSourceFiles().some(file => file.fileName.includes('/libs/ngx-ui/')), 'ngx-utils source must not reach ngx-ui');
    for (const name of ['LIB_STORAGE', 'persistedSignal', 'ApiAvailabilityService', 'apiAvailabilityInterceptor', 'ConnectionQualityService',
        'ConnectionHealthService', 'withChunkLoadRetry', 'ChunkLoadRecoveryService']) assert.ok(exported.includes(name), `${name} is missing`);
    assert.ok(!program.getSourceFiles().some(file => file.fileName.includes('/libs/contracts/generated/angular/')), 'ngx-utils source must not reach the generated Angular client');
    const manifest = JSON.parse(readFileSync(resolve(packageRoot, 'package.json'), 'utf8'));
    assert.ok(!Object.hasOwn(manifest.peerDependencies, '@singularity/ngx-auth'), 'ngx-auth is not a peer of ngx-utils');
    assert.ok(!Object.hasOwn(manifest.devDependencies ?? {}, '@singularity/ngx-auth'));
    assert.ok(!Object.hasOwn(manifest.peerDependencies, '@singularity/ngx-ui'), 'ngx-ui is not a peer of ngx-utils (LIB-14)');
    assert.ok(!Object.hasOwn(manifest.devDependencies ?? {}, '@singularity/ngx-ui'));
});

test('public declarations preserve every source export and typecheck for consumers', () => {
    const config = readConfig('tsconfig.build.json');
    const program = ts.createProgram([entryPath, declarationPath], { ...config.options, noEmit: true });
    assertNoDiagnostics(program);
    const checker = program.getTypeChecker();
    const exportedNames = file => checker.getExportsOfModule(checker.getSymbolAtLocation(program.getSourceFile(file))).map(symbol => symbol.name).sort();
    assert.deepEqual(exportedNames(declarationPath), exportedNames(entryPath));
    const declaration = readFileSync(declarationPath, 'utf8');
    assert.ok(!declaration.includes("'@singularity/contracts/angular'"));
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
    assert.ok(imports.includes('@singularity/contracts/analytics-events'));
    assert.ok(!imports.includes('@singularity/contracts/angular'), 'ngx-utils must not import the generated Angular client');
    assert.ok(!imports.includes('@singularity/ngx-auth'), 'ngx-utils must not import ngx-auth');
    assert.ok(!imports.includes('@singularity/ngx-ui'), 'ngx-utils must not import ngx-ui');
    assert.ok(!imports.includes('@singularity/contracts'), 'The contracts root must not enter the runtime');
    assert.ok(!/\b(?:zod|zodios|\w+Schema)\b/.test(runtime), 'Contract schemas must not be bundled');
    assert.ok(imports.every(specifier => !specifier.startsWith('.') && !specifier.includes('/libs/') && !specifier.includes('/dist/')));
    assert.ok(!/class (?:AuthService|FinancialService|FeatureFlagsService)\b/.test(runtime), 'Dependency implementations must not be bundled');
    for (const service of ['TranslationService', 'ThemeService']) {
        assert.ok(new RegExp(`ɵɵngDeclareFactory\\(\\{[^\\n]*type: ${service}[, }]`).test(runtime));
        assert.ok(new RegExp(`ɵɵngDeclareInjectable\\(\\{[^\\n]*type: ${service}[, }]`).test(runtime));
    }
    assert.ok(!/ɵɵdefine(?:Injectable|NgModule|Component|Pipe)\(/.test(runtime));
    assert.ok(!/vitest|test-setup/.test(runtime));
    const manifest = JSON.parse(readFileSync(resolve(outputRoot, 'package.json'), 'utf8'));
    assert.equal(manifest.exports['.'].types, './types/singularity-ngx-utils.d.ts');
    assert.ok(manifest.peerDependencies['@singularity/contracts']);
    assert.ok(!manifest.peerDependencies['@singularity/ngx-auth'], 'ngx-auth is not a peer of ngx-utils');
    assert.ok(!manifest.peerDependencies['@singularity/ngx-ui'], 'ngx-ui is not a peer of ngx-utils');
});
