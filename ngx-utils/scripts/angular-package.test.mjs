import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, URL } from 'node:url';
import ts from 'typescript';

const packageRoot = fileURLToPath(new URL('../', import.meta.url));
const workspaceRoot = resolve(packageRoot, '../../..');
const entryPath = resolve(packageRoot, 'src/index.ts');
const outputRoot = resolve(workspaceRoot, 'dist/libs/kit/ngx-utils');
const declarationPath = resolve(outputRoot, 'types/singularity-ngx-utils.d.ts');
const runtimePath = resolve(outputRoot, 'fesm2022/singularity-ngx-utils.mjs');
/** Will be published; the API contract will not (epic 74), so nothing here may reach it. */
const privateSpecifiers = ['@singularity/contracts', '@singularity/http-contract']; // lib-repos:allow: asserts the dependency is absent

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

test('the development program stays inside the package: no workspace library source enters it', () => {
    const config = readConfig('tsconfig.lib.json');
    // ng-packagr replaces the workspace rootDir with the entry point's src
    // directory, so any source from outside it would fail with TS6059.
    const program = ts.createProgram([entryPath], { ...config.options, rootDir: resolve(packageRoot, 'src'), noEmit: true });
    assertNoDiagnostics(program);
    assert.ok(!program.getSourceFiles().some(file => file.fileName.includes('/libs/') && !file.fileName.startsWith(`${packageRoot}`)),
        'ngx-utils must not compile against another workspace library');
});

for (const name of ['tsconfig.build.json', 'tsconfig.lib.prod.json']) {
    test(`${name} keeps dependency source and test setup out of the package program`, () => {
        const config = readConfig(name);
        assert.ok(!config.fileNames.some(file => /(?:test-setup|\.spec|\.test)\.ts$/.test(file)));
        // No `paths` alias leads anywhere private (a stale node_modules link may
        // still resolve one; the program below proves none is reached).
        assert.deepEqual(Object.keys(config.options.paths ?? {}).filter(name => privateSpecifiers.some(p => name === p || name.startsWith(`${p}/`))), []);
        const program = ts.createProgram(config.fileNames, { ...config.options, rootDir: resolve(packageRoot, 'src'), noEmit: true });
        assertNoDiagnostics(program);
        const files = program.getSourceFiles();
        assert.ok(files.every(file => file.isDeclarationFile || file.fileName.startsWith(`${resolve(packageRoot, 'src')}/`)));
        assert.ok(!files.some(file => /vitest|test-setup/.test(file.fileName)));
        assert.ok(!files.some(file => file.fileName.includes('/libs/contracts/')), 'ngx-utils must not compile against contracts'); // lib-repos:allow: asserts the dependency is absent
        assert.ok(!files.some(file => file.fileName.includes('/ngx-auth/')), 'ngx-utils must not compile against ngx-auth');
        assert.ok(!files.some(file => file.fileName.includes('/ngx-ui/')), 'ngx-utils must not compile against ngx-ui');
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
    assert.ok(!program.getSourceFiles().some(file => file.fileName.includes('/libs/kit/ngx-auth/')), 'ngx-utils source must not reach ngx-auth');
    // Audit LIB-14: ngx-ui depends on ngx-utils (its banners render these
    // services), so ngx-utils reaching ngx-ui back would be a package cycle.
    assert.ok(!program.getSourceFiles().some(file => file.fileName.includes('/libs/kit/ngx-ui/')), 'ngx-utils source must not reach ngx-ui');
    for (const name of ['LIB_STORAGE', 'persistedSignal', 'ApiAvailabilityService', 'apiAvailabilityInterceptor', 'ConnectionQualityService',
        'ConnectionHealthService', 'withChunkLoadRetry', 'ChunkLoadRecoveryService']) assert.ok(exported.includes(name), `${name} is missing`);
    assert.ok(!program.getSourceFiles().some(file => file.fileName.includes('/libs/contracts/')), 'ngx-utils source must not reach contracts'); // lib-repos:allow: asserts the dependency is absent
    assert.ok(!exported.includes('ClientFunnelEvent'), 'the client funnel events are the app\'s, from its contract');
    const manifest = JSON.parse(readFileSync(resolve(packageRoot, 'package.json'), 'utf8'));
    assert.ok(!Object.hasOwn(manifest.peerDependencies, '@singularity/ngx-auth'), 'ngx-auth is not a peer of ngx-utils');
    assert.ok(!Object.hasOwn(manifest.devDependencies ?? {}, '@singularity/ngx-auth'));
    assert.ok(!Object.hasOwn(manifest.peerDependencies, '@singularity/ngx-ui'), 'ngx-ui is not a peer of ngx-utils (LIB-14)');
    assert.ok(!Object.hasOwn(manifest.devDependencies ?? {}, '@singularity/ngx-ui'));
    for (const field of ['dependencies', 'peerDependencies', 'devDependencies']) {
        assert.deepEqual(Object.keys(manifest[field] ?? {}).filter(name => name.startsWith('@singularity/')), [], `${field} names a workspace package`);
    }
});

test('public declarations preserve every source export and typecheck for consumers', () => {
    const config = readConfig('tsconfig.build.json');
    const program = ts.createProgram([entryPath, declarationPath], { ...config.options, noEmit: true });
    assertNoDiagnostics(program);
    const checker = program.getTypeChecker();
    const exportedNames = file => checker.getExportsOfModule(checker.getSymbolAtLocation(program.getSourceFile(file))).map(symbol => symbol.name).sort();
    assert.deepEqual(exportedNames(declarationPath), exportedNames(entryPath));
    const declaration = readFileSync(declarationPath, 'utf8');
    assert.ok(!/['"]@singularity\//.test(declaration), 'the declarations import no workspace package');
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
    const options = { ...config.options, skipLibCheck: false, skipDefaultLibCheck: false, paths: Object.fromEntries(Object.entries({ ...peers, '@singularity/ngx-utils': declarationPath }).map(([name, file]) => [name, [file]])), noEmit: true };
    const host = ts.createCompilerHost(options);
    const getSourceFile = host.getSourceFile.bind(host);
    host.getSourceFile = (fileName, languageVersion, onError, shouldCreateNewSourceFile) =>
        fileName === consumerPath
            ? ts.createSourceFile(fileName, [
                "export * from '@singularity/ngx-utils';",
                "import { createAttribution, PosthogService, type AnalyticsContract } from '@singularity/ngx-utils';",
                "interface Events { bank_link_started: { provider: 'plaid' | 'simplefin' } }",
                'declare const analytics: PosthogService<Events>;',
                "analytics.capture('bank_link_started', { provider: 'plaid' });",
                '// @ts-expect-error Events outside the app\'s map cannot be captured.',
                "analytics.capture('signup_completed', { origin_host: 'example.com' });",
                '// @ts-expect-error Event properties remain constrained.',
                "analytics.capture('bank_link_started', { provider: 'unknown' });",
                "export const contract: AnalyticsContract = { attributionParams: ['utm_source'], distinctId: String };",
                "export const handoff = createAttribution(['utm_source'] as const);",
            ].join('\n'), languageVersion)
            : getSourceFile(fileName, languageVersion, onError, shouldCreateNewSourceFile);
    assertNoDiagnostics(ts.createProgram([consumerPath], options, host));
});

test('production runtime keeps workspace dependencies external and Angular compilation partial', () => {
    const runtime = readFileSync(runtimePath, 'utf8');
    const source = ts.createSourceFile(runtimePath, runtime, ts.ScriptTarget.ES2022, true, ts.ScriptKind.JS);
    const imports = source.statements.filter(ts.isImportDeclaration).map(statement => statement.moduleSpecifier.text);
    assert.ok(!imports.some(specifier => specifier.startsWith('@singularity/')), 'ngx-utils must import no workspace package');
    assert.ok(!imports.includes('@singularity/ngx-auth'), 'ngx-utils must not import ngx-auth');
    assert.ok(!imports.includes('@singularity/ngx-ui'), 'ngx-utils must not import ngx-ui');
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
    assert.ok(!Object.keys(manifest.peerDependencies ?? {}).some(name => name.startsWith('@singularity/')), 'ngx-utils peers on no workspace package');
    assert.ok(!manifest.peerDependencies['@singularity/ngx-auth'], 'ngx-auth is not a peer of ngx-utils');
    assert.ok(!manifest.peerDependencies['@singularity/ngx-ui'], 'ngx-ui is not a peer of ngx-utils');
});
