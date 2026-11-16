/**
 * Builds an OpenAPI 3.1 document from route definitions, with `z.toJSONSchema`
 * and nothing else doing the schema work:
 *
 * - Registry form. Every schema with an id (`.meta({ id })`, or held in
 *   `componentIds`) that a route reaches is a component, named by `uri` (`#/components/schemas/<id>`). Inline route
 *   schemas (a parameter object, an anonymous body) join the same registry
 *   under a reserved slot id, so their `$ref`s resolve the same way, and are
 *   inlined into the operation afterwards.
 * - Request bodies convert with `io: 'input'`, responses with `io: 'output'`.
 *   Parameters take their schema from `io: 'output'` (what the server decodes
 *   the wire string to: `z.stringbool()` is `boolean`, `z.coerce.number()` an
 *   `integer`) and `required` from `io: 'input'` (whether a client may omit
 *   it). A component reached from both sides must convert the same way on
 *   both, or the build fails: give the two shapes two ids.
 * - Every correction to zod's output is an `override` (`correct` below),
 *   applied as each schema is emitted. Nothing rewrites the emitted text.
 *
 * The document is complete on its own: `info`, `servers`, `tags`,
 * `securitySchemes` and the global `security` are arguments, and the build
 * refuses a route naming a tag or scheme the document does not declare.
 */
import { z } from 'zod';
import { routeBody, type ExtensionKey, type HttpMethod, type RouteDefinition, type SecurityRequirement } from './route';

export type JsonSchema = Record<string, unknown>;

export interface OpenApiInfo {
    readonly title: string;
    readonly version: string;
    readonly description?: string;
    readonly contact?: { readonly name?: string; readonly url?: string; readonly email?: string };
}
export interface OpenApiServer { readonly url: string; readonly description?: string }
export interface OpenApiTag { readonly name: string; readonly description?: string }
/** Specification extensions (`x-test-vectors`), written as they are. */
export type Extensions = Readonly<Record<ExtensionKey, unknown>>;
export type SecuritySchemeObject = (
    | { readonly type: 'apiKey'; readonly in: 'header' | 'query' | 'cookie'; readonly name: string; readonly description?: string }
    | { readonly type: 'http'; readonly scheme: string; readonly bearerFormat?: string; readonly description?: string }
) & Extensions;

export interface DocumentOptions {
    readonly info: OpenApiInfo;
    readonly servers: readonly OpenApiServer[];
    readonly tags: readonly OpenApiTag[];
    readonly securitySchemes: Readonly<Record<string, SecuritySchemeObject>>;
    /** The document's global security, applying to any route that sets none. */
    readonly security: readonly SecurityRequirement[];
    readonly routes: readonly RouteDefinition[];
    /**
     * Components the document carries whether or not a route reaches them
     * (a document's declared `components.schemas`, which clients generate
     * models for). Each must have an id (`.meta({ id })` or
     * `componentIds`). One no route reaches converts as a response does.
     */
    readonly components?: readonly z.ZodType[];
    /**
     * Component ids kept off the schemas themselves: each schema here is a
     * component, named by its id, as if it had `.meta({ id })`. zod's own
     * conversion writes a root that carries an id as a bare `$ref`, which
     * tools converting one schema alone (nestjs-zod's Swagger cleanup) refuse;
     * ids held here reach only this builder. An id here wins over a schema's
     * `.meta({ id })`; the schemas' other metadata is read as before.
     */
    readonly componentIds?: ReadonlyMap<z.ZodType, string>;
    /**
     * How a property with a `.default()` is described in a response.
     * `'required'` (the default): as zod's output side has it, always present,
     * so a component with one reached from a request and a response converts
     * two ways and needs two ids. `'optional'`: as OpenAPI's `default` means
     * it, optional with its default on both sides, so the component is one.
     * The converted YAML uses `'optional'`, which is how the YAML spells it.
     */
    readonly defaultedProperties?: 'required' | 'optional';
    /**
     * How a `z.object` (which strips unknown keys rather than refusing
     * them) is described in a response. `'closed'` (the default): as zod's
     * output side has it, `additionalProperties: false`, while its request
     * side leaves it open, so a component of one reached from a request and
     * a response converts two ways and needs two ids. `'open'`: as the
     * request side has it, with no `additionalProperties`, so the
     * component is one. The object's contract is its declared properties
     * either way: the server drops any other key, it does not refuse it.
     * `z.strictObject` and `z.looseObject` are unaffected.
     */
    readonly strippedObjects?: 'closed' | 'open';
}

export interface OpenApiParameter {
    name: string;
    in: 'path' | 'query' | 'header';
    required: boolean;
    description?: string;
    deprecated?: boolean;
    schema: JsonSchema;
}
export interface OpenApiHeader {
    description?: string;
    required?: true;
    deprecated?: boolean;
    schema: JsonSchema;
}
export interface OpenApiResponse {
    description: string;
    headers?: Record<string, OpenApiHeader>;
    content?: Partial<Record<string, { schema: JsonSchema }>>;
}
export interface OpenApiOperation {
    summary: string;
    description?: string;
    operationId: string;
    tags: string[];
    security?: SecurityRequirement[];
    deprecated?: boolean;
    parameters?: OpenApiParameter[];
    requestBody?: { description?: string; required: boolean; content: Partial<Record<string, { schema: JsonSchema }>> };
    responses: Partial<Record<string, OpenApiResponse>>;
    [extension: ExtensionKey]: unknown;
}
export interface OpenApiDocument {
    openapi: '3.1.0';
    info: OpenApiInfo;
    servers: OpenApiServer[];
    tags: OpenApiTag[];
    paths: Partial<Record<string, Partial<Record<HttpMethod, OpenApiOperation>>>>;
    components: { schemas: Partial<Record<string, JsonSchema>>; securitySchemes: Record<string, SecuritySchemeObject> };
    security: SecurityRequirement[];
}

export const componentUri = (id: string): string => `#/components/schemas/${id}`;
const SLOT = '~slot-';
const ERROR_PREFIX = 'http document: ';
const SHARED = '__shared';
type Io = 'input' | 'output';
interface Side { readonly io: Io; readonly defaultedProperties: 'required' | 'optional'; readonly strippedObjects: 'closed' | 'open' }

// ── corrections ─────────────────────────────────────────────────────────────

const COMPOSITE = ['$ref', 'enum', 'const', 'anyOf', 'oneOf', 'allOf'] as const;
/** The metadata key that keeps a defaulted response property in `required` (correction 6). */
const DOCUMENT_REQUIRED = 'documentRequired';
/** zod's string format names, as JSON Schema's `format`. */
const JSON_FORMATS: Partial<Record<string, string>> = { datetime: 'date-time', url: 'uri', guid: 'uuid' };

interface ZodInternals {
    _zod: {
        def: {
            type: string;
            check?: string;
            format?: string;
            pattern?: RegExp;
            innerType?: ZodInternals;
            values?: readonly unknown[];
            shape?: Readonly<Partial<Record<string, ZodInternals>>>;
            catchall?: ZodInternals;
        };
    };
}
const internals = (schema: unknown): ZodInternals['_zod'] => (schema as ZodInternals)._zod;
const isNullBranch = (branch: unknown): boolean =>
    typeof branch === 'object' && branch !== null && Object.keys(branch).length === 1 && (branch as JsonSchema)['type'] === 'null';

/**
 * The `override`: what zod writes, said the way the document says it. Each
 * rule is idempotent, so a parent may re-apply it to a child it absorbs.
 *
 * 1. A string format zod knows (`z.iso.datetime()`, `z.email()`…) is its
 *    `format`; zod's implementation regex is not copied in as `pattern`,
 *    and a `.regex()` of the author's beside it is the `pattern`.
 * 2. `z.record(z.string(), V)` is `additionalProperties: V` with no
 *    `propertyNames` (every JSON key is a string); `V = z.unknown()` is
 *    `additionalProperties: true`.
 * 3. A nullable primitive, array or inline object (or record) is
 *    `type: [T, 'null']` beside its own keywords (`maxLength`, `pattern`,
 *    `format`, `properties`, `description`), not an `anyOf`. A nullable
 *    inline enum is `type: [T, 'null']` with `null` among its `enum`
 *    values: typescript-angular keeps a description beside it, and drops
 *    one beside a `oneOf`. Anything else nullable (a `$ref`) is
 *    `oneOf: [X, { type: 'null' }]`, the spec's spelling.
 * 2b. Any other object open to unknown keys (`z.looseObject`) is
 *    `additionalProperties: true`, not zod's `{}`; one with no properties
 *    at all (`z.looseObject({})`) is a bare `type: object`, which says the
 *    same and is what typescript-angular types as `object`.
 * 4. `z.discriminatedUnion` is a plain `oneOf`, with no `discriminator`.
 *    Each branch already pins the property to its own value, which is all a
 *    validator or generator needs; given a `discriminator`, the Rust
 *    generator emits an internally tagged enum whose branches still require
 *    the tag, so every value fails to deserialize. typescript-angular emits
 *    the same union either way.
 * 5. A numeric `z.literal` is an `enum`, even of one value, and `integer`
 *    when every value is one: `type: integer, enum: [409]`, as the YAML
 *    spells it, so the clients' enums do not change (zod writes
 *    `type: number, const: 409`). A boolean literal keeps `const`
 *    (`MinecraftSupportCapabilities`).
 * 6. With `defaultedProperties: 'optional'`, a response object does not
 *    list a property that has a default in `required`, as a request's does
 *    not (zod's output side always lists it). A property marked
 *    `.meta({ documentRequired: true })` is listed all the same: a response
 *    that always carries a property the validator would default (the spec's
 *    `required` beside a `default`). The marker itself is not written.
 * 7. With `strippedObjects: 'open'`, a response `z.object` (no catchall:
 *    unknown keys are stripped) has no `additionalProperties: false`, as
 *    its request side does not.
 */
// Not corrected, on purpose: `.int()` keeps the `minimum`/`maximum` zod
// writes (±(2^53−1), the range it accepts). typescript-angular ignores them;
// the Rust generator, with `bestFitInt`, reads them as `i64` where a bare
// `integer` would be `i32`. A `format: int64` would say the same but changes
// the Angular services' `encodeParam` arguments.
function correct(zodSchema: unknown, json: JsonSchema, side: Side): void {
    const zod = internals(zodSchema);
    const def = zod.def;
    if (DOCUMENT_REQUIRED in json) delete json[DOCUMENT_REQUIRED];
    if ('$ref' in json) return dropRestatements(def, json, side);

    if (side.io === 'output' && side.defaultedProperties === 'optional' && def.type === 'object' && Array.isArray(json['required'])) {
        const shape = def.shape ?? {};
        const required = (json['required'] as string[]).filter(name => {
            const property = shape[name];
            return property === undefined || internals(property).def.type !== 'default'
                || z.globalRegistry.get(property as unknown as z.ZodType)?.[DOCUMENT_REQUIRED] === true;
        });
        if (required.length > 0) json['required'] = required;
        else delete json['required'];
    }

    if (isOpenedStrip(def, json, side)) delete json['additionalProperties'];

    if (def.check === 'string_format') {
        const own = def.pattern?.source;
        if (own !== undefined && json['pattern'] === own) delete json['pattern'];
        // With a pattern of its own beside the format's, zod moves both into
        // `allOf` and drops `format`: keep the author's, restore the format.
        if (Array.isArray(json['allOf'])) {
            const isPattern = (branch: unknown): branch is { pattern: string } =>
                typeof branch === 'object' && branch !== null && Object.keys(branch).length === 1 && typeof (branch as JsonSchema)['pattern'] === 'string';
            const rest = (json['allOf'] as unknown[]).filter(branch => !(isPattern(branch) && branch.pattern === own));
            const [only] = rest;
            if (rest.length === 1 && isPattern(only) && !('pattern' in json)) {
                json['pattern'] = only.pattern;
                delete json['allOf'];
            } else if (rest.length === 0) {
                delete json['allOf'];
            } else {
                json['allOf'] = rest;
            }
        }
        if (json['format'] === undefined && def.format !== undefined) json['format'] = JSON_FORMATS[def.format] ?? def.format;
    }

    if (def.type === 'record') {
        const names = json['propertyNames'] as JsonSchema | undefined;
        if (names !== undefined && Object.keys(names).length === 1 && names['type'] === 'string') delete json['propertyNames'];
    }
    if (def.type === 'record' || def.type === 'object') {
        const values = json['additionalProperties'];
        if (typeof values === 'object' && values !== null && Object.keys(values).length === 0) json['additionalProperties'] = true;
    }
    if (def.type === 'object' && json['additionalProperties'] === true && Object.keys(def.shape ?? {}).length === 0
        && typeof json['properties'] === 'object' && json['properties'] !== null && Object.keys(json['properties']).length === 0) {
        delete json['properties'];
        delete json['additionalProperties'];
    }

    if (def.type === 'literal' && def.values !== undefined && def.values.length > 0 && def.values.every(v => typeof v === 'number')) {
        if ('const' in json) {
            json['enum'] = [json['const']];
            delete json['const'];
        }
        if (def.values.every(v => Number.isInteger(v))) json['type'] = 'integer';
    }

    if (def.type === 'nullable' && Array.isArray(json['anyOf']) && json['anyOf'].length === 2 && isNullBranch(json['anyOf'][1])) {
        const inner = json['anyOf'][0] as JsonSchema;
        if (def.innerType !== undefined && !('$ref' in inner)) correct(def.innerType, inner, side);
        const type = inner['type'];
        delete json['anyOf'];
        if (typeof type === 'string' && COMPOSITE.every(key => !(key in inner))) {
            Object.assign(json, { ...inner, ...json, type: [type, 'null'] });
        } else if (typeof type === 'string' && Array.isArray(inner['enum']) && COMPOSITE.every(key => key === 'enum' || !(key in inner))) {
            Object.assign(json, { ...inner, ...json, type: [type, 'null'], enum: [...(inner['enum'] as unknown[]), null] });
        } else {
            json['oneOf'] = [inner, { type: 'null' }];
        }
    }
}

/**
 * A component with metadata of its own (`Goal.meta({ description })`) is a
 * clone, written as a `$ref` plus the keys where the clone's JSON differs
 * from the component's. zod compares the clone's uncorrected JSON with the
 * corrected component, so every key a correction changed reappears beside
 * the reference, restating the component wrongly. Those restatements, and
 * only those, are dropped; the reference's own annotations stay.
 */
function dropRestatements(def: ZodInternals['_zod']['def'], json: JsonSchema, side: Side): void {
    if (def.type === 'literal' && json['type'] === 'number') delete json['type'];
    if (def.check === 'string_format' && def.pattern !== undefined && json['pattern'] === def.pattern.source) delete json['pattern'];
    if (def.type === 'record' || def.type === 'object') {
        const values = json['additionalProperties'];
        if (typeof values === 'object' && values !== null && Object.keys(values).length === 0) delete json['additionalProperties'];
        const names = json['propertyNames'] as JsonSchema | undefined;
        if (def.type === 'record' && names !== undefined && Object.keys(names).length === 1 && names['type'] === 'string') delete json['propertyNames'];
        if (def.type === 'object' && side.io === 'output' && side.defaultedProperties === 'optional') delete json['required'];
        if (isOpenedStrip(def, json, side)) delete json['additionalProperties'];
    }
}

/** Correction 7: a stripping `z.object`'s `additionalProperties: false`, on a response, under `strippedObjects: 'open'`. */
function isOpenedStrip(def: ZodInternals['_zod']['def'], json: JsonSchema, side: Side): boolean {
    return side.io === 'output' && side.strippedObjects === 'open' && def.type === 'object'
        && def.catchall === undefined && json['additionalProperties'] === false;
}

// ── conversion ──────────────────────────────────────────────────────────────

/** Where a build reads component ids: `componentIds`, then zod's global registry (`.meta({ id })`). */
interface Ids {
    of(schema: z.ZodType): string | undefined;
    schema(id: string): z.ZodType | undefined;
    /** The metadata zod's conversion reads: the global registry's, with these ids. */
    readonly metadata: z.core.$ZodRegistry<z.core.GlobalMeta>;
}

function idsFrom(componentIds: ReadonlyMap<z.ZodType, string> = new Map()): Ids {
    const byId = new Map<string, z.ZodType>();
    for (const [schema, id] of componentIds) {
        const other = byId.get(id);
        if (other !== undefined && other !== schema) throw duplicateId(id);
        byId.set(id, schema);
    }
    const of = (schema: z.ZodType): string | undefined => componentIds.get(schema) ?? z.globalRegistry.get(schema)?.id;
    // zod's conversion reads metadata through `get` alone (an id, a
    // description); everything but a held id comes from the global registry.
    const metadata = {
        get(schema: z.ZodType) {
            const meta = z.globalRegistry.get(schema);
            const id = componentIds.get(schema);
            return id === undefined ? meta : { ...meta, id };
        },
        has: (schema: z.ZodType) => componentIds.has(schema) || z.globalRegistry.has(schema),
    } as unknown as z.core.$ZodRegistry<z.core.GlobalMeta>;
    return { of, schema: id => byId.get(id) ?? (z.globalRegistry._idmap.get(id) as z.ZodType | undefined), metadata };
}

interface Conversion { readonly root: Map<z.ZodType, JsonSchema>; readonly components: Partial<Record<string, JsonSchema>> }

const duplicateId = (id: string): Error =>
    new Error(`${ERROR_PREFIX}component id ${id} names two different schemas; every \`.meta({ id })\` must be unique in the process`);

/**
 * Converts `roots` in one registry pass. A component a root reaches but the
 * registry does not hold comes back under `__shared`; it is added by its id
 * (the global registry's id index) and the pass repeats until none does.
 *
 * zod lets a second schema take an id the global registry already holds (the
 * index then names the later one). Two roots sharing an id are refused here;
 * two reached ones zod's conversion refuses itself, and its error is
 * rethrown as this builder's. An id the local registry already holds coming
 * back under `__shared` is the same clash, refused rather than looped on.
 */
function convert(roots: readonly z.ZodType[], side: Side, ids: Ids): Conversion {
    const { io } = side;
    const registry = z.registry<{ id: string }>();
    const slotOf = new Map<z.ZodType, string>();
    for (const root of roots) {
        if (registry.has(root)) continue;
        const id = ids.of(root) ?? `${SLOT}${slotOf.size}`;
        if (id.startsWith(SLOT)) slotOf.set(root, id);
        else if (registry._idmap.has(id)) throw duplicateId(id);
        registry.add(root, { id });
    }
    for (;;) {
        let schemas: Partial<Record<string, JsonSchema>>;
        try {
            ({ schemas } = z.toJSONSchema(registry, {
                io,
                metadata: ids.metadata,
                target: 'draft-2020-12',
                uri: componentUri,
                unrepresentable: 'throw',
                cycles: 'ref',
                reused: 'inline',
                override: ({ zodSchema, jsonSchema }) => correct(zodSchema, jsonSchema as JsonSchema, side),
            }) as { schemas: Partial<Record<string, JsonSchema>> });
        } catch (error) {
            // zod's own refusal of two reached schemas sharing an id, said as ours.
            const id = error instanceof Error ? /^Duplicate schema id "(.+?)"/.exec(error.message)?.[1] : undefined;
            throw id === undefined ? error : duplicateId(id);
        }
        const shared = schemas[SHARED]?.['$defs'] as Record<string, unknown> | undefined;
        if (shared === undefined) {
            const root = new Map<z.ZodType, JsonSchema>();
            const components: Partial<Record<string, JsonSchema>> = {};
            for (const [id, body] of Object.entries(schemas)) {
                const { $schema: _schema, $id: _id, ...json } = body ?? {};
                if (!id.startsWith(SLOT)) components[id] = json;
            }
            for (const schema of roots) {
                const id = ids.of(schema);
                if (id !== undefined) {
                    root.set(schema, { $ref: componentUri(id) });
                } else {
                    const { $schema: _schema, $id: _id, ...json } = schemas[slotOf.get(schema) ?? ''] ?? {};
                    root.set(schema, json);
                }
            }
            assertNoSlotRefs({ ...components, ...Object.fromEntries([...root].map(([, json], i) => [String(i), json])) });
            return { root, components };
        }
        for (const id of Object.keys(shared)) {
            const schema = ids.schema(id);
            if (schema === undefined) throw new Error(`${ERROR_PREFIX}component ${id} is reached but not registered`);
            if (registry._idmap.has(id)) throw duplicateId(id);
            registry.add(schema, { id });
        }
    }
}

function assertNoSlotRefs(tree: unknown): void {
    if (Array.isArray(tree)) return tree.forEach(assertNoSlotRefs);
    if (typeof tree !== 'object' || tree === null) return;
    for (const [key, value] of Object.entries(tree)) {
        if (key === '$ref' && typeof value === 'string' && value.includes(SLOT)) {
            throw new Error(ERROR_PREFIX + 'an inline route schema is reused inside another schema; give it `.meta({ id })`');
        }
        assertNoSlotRefs(value);
    }
}

function refsIn(tree: unknown, into: Set<string>): Set<string> {
    if (Array.isArray(tree)) tree.forEach(item => refsIn(item, into));
    else if (typeof tree === 'object' && tree !== null) {
        for (const [key, value] of Object.entries(tree)) {
            if (key === '$ref' && typeof value === 'string' && value.startsWith(componentUri(''))) into.add(value.slice(componentUri('').length));
            else refsIn(value, into);
        }
    }
    return into;
}

/** The components `roots` reach, transitively. */
function closure(roots: Iterable<JsonSchema>, components: Partial<Record<string, JsonSchema>>): Set<string> {
    const reached = new Set<string>();
    const queue = [...refsIn([...roots], new Set())];
    while (queue.length > 0) {
        const id = queue.pop() as string;
        if (reached.has(id)) continue;
        reached.add(id);
        queue.push(...refsIn(components[id], new Set()));
    }
    return reached;
}

// ── the document ────────────────────────────────────────────────────────────

const LOCATIONS = [['params', 'path'], ['query', 'query'], ['headers', 'header']] as const;

/**
 * One complete document from `options`. Pure: each call converts its own
 * routes in registries of its own, so one process may build any number of
 * documents (api-time's, discord-bot's, pmd-world's), each holding only the
 * components its routes reach. Component ids are zod's global registry's,
 * though, and so unique per process across every document loaded (README.md).
 * A refusal names the document by its `info.title`.
 */
export function buildOpenApiDocument(options: DocumentOptions): OpenApiDocument {
    try {
        return build(options);
    } catch (error) {
        if (error instanceof Error && error.message.startsWith(ERROR_PREFIX)) {
            error.message = `http document ${JSON.stringify(options.info.title)}: ${error.message.slice(ERROR_PREFIX.length)}`;
        }
        throw error;
    }
}

function build(options: DocumentOptions): OpenApiDocument {
    const { routes } = options;
    validate(options);
    const ids = idsFrom(options.componentIds);

    const inputRoots: z.ZodType[] = [];
    const outputRoots: z.ZodType[] = [];
    for (const route of routes) {
        for (const [slot] of LOCATIONS) {
            const object = route[slot];
            if (object === undefined) continue;
            inputRoots.push(object);
            outputRoots.push(object);
        }
        const body = routeBody(route);
        if (body !== undefined) inputRoots.push(body.schema);
        for (const response of Object.values(route.responses)) {
            if (response === undefined) continue;
            if (response.body !== undefined) outputRoots.push(response.body);
            outputRoots.push(...Object.values(response.alternatives ?? {}));
            if (response.headers !== undefined) outputRoots.push(response.headers);
        }
    }
    const declared = options.components ?? [];
    for (const schema of declared) {
        if (ids.of(schema) === undefined) throw new Error(`${ERROR_PREFIX}a declared component has no id (\`.meta({ id })\` or \`componentIds\`)`);
        outputRoots.push(schema);
    }
    const defaultedProperties = options.defaultedProperties ?? 'required';
    const strippedObjects = options.strippedObjects ?? 'closed';
    const input = convert(inputRoots, { io: 'input', defaultedProperties, strippedObjects }, ids);
    const output = convert(outputRoots, { io: 'output', defaultedProperties, strippedObjects }, ids);

    const paths: OpenApiDocument['paths'] = {};
    const inputSide: JsonSchema[] = [];
    const outputSide: JsonSchema[] = [];
    for (const route of routes) {
        const parameters: OpenApiParameter[] = [];
        for (const [slot, location] of LOCATIONS) {
            const object = route[slot];
            if (object === undefined) continue;
            const decoded = output.root.get(object) as JsonSchema;
            const accepted = input.root.get(object) as JsonSchema;
            const required = new Set((accepted['required'] as string[] | undefined) ?? []);
            for (const [name, property] of Object.entries((decoded['properties'] ?? {}) as Record<string, JsonSchema>)) {
                const { description, deprecated, ...written } = property;
                // A parameter that references a component carries no `default`
                // beside its `$ref`: the Rust generator reads `{ $ref, default }`
                // (or `allOf: [$ref]` with one) as a composed type and names it
                // `models::models::<Name>`, which does not compile, and the
                // Angular client is the same either way. The server still applies
                // the default: the route's zod schema is what validates.
                const { default: _default, ...referenced } = written;
                const schema = typeof written['$ref'] === 'string' ? referenced : written;
                if (location === 'path' && !required.has(name)) throw new Error(`${ERROR_PREFIX}${route.operationId}: path parameter ${name} must be required`);
                outputSide.push(schema);
                parameters.push({
                    name,
                    in: location,
                    required: location === 'path' || required.has(name),
                    ...(typeof description === 'string' ? { description } : {}),
                    ...(deprecated === true ? { deprecated } : {}),
                    schema,
                });
            }
        }

        const body = routeBody(route);
        let requestBody: OpenApiOperation['requestBody'];
        if (body !== undefined) {
            const schema = input.root.get(body.schema) as JsonSchema;
            inputSide.push(schema);
            requestBody = {
                ...(body.description !== undefined ? { description: body.description } : {}),
                required: body.required ?? !body.schema.safeParse(undefined).success,
                content: { [body.contentType ?? 'application/json']: { schema } },
            };
        }
        const operation: OpenApiOperation = {
            summary: route.summary,
            ...(route.description !== undefined ? { description: route.description } : {}),
            operationId: route.operationId,
            tags: [...route.tags],
            ...(route.security !== undefined ? { security: route.security.map(requirement => ({ ...requirement })) } : {}),
            ...(route.deprecated === true ? { deprecated: true } : {}),
            ...(parameters.length > 0 ? { parameters } : {}),
            ...(requestBody !== undefined ? { requestBody } : {}),
            responses: {},
            ...route.extensions,
        };
        for (const [status, response] of Object.entries(route.responses)) {
            if (response === undefined) continue;
            const emitted: OpenApiResponse = { description: response.description };
            if (response.headers !== undefined) {
                const headers = output.root.get(response.headers) as JsonSchema;
                const required = new Set((headers['required'] as string[] | undefined) ?? []);
                emitted.headers = {};
                for (const [name, property] of Object.entries((headers['properties'] ?? {}) as Record<string, JsonSchema>)) {
                    const { description, deprecated, ...schema } = property;
                    outputSide.push(schema);
                    emitted.headers[name] = {
                        ...(typeof description === 'string' ? { description } : {}),
                        ...(required.has(name) ? { required: true as const } : {}),
                        ...(deprecated === true ? { deprecated } : {}),
                        schema,
                    };
                }
            }
            if (response.body !== undefined) {
                const content: NonNullable<OpenApiResponse['content']> = {};
                for (const [type, body] of [[response.contentType ?? 'application/json', response.body] as const, ...Object.entries(response.alternatives ?? {})]) {
                    if (type in content) throw new Error(`${ERROR_PREFIX}${route.operationId}: response ${status} declares ${type} twice`);
                    const schema = output.root.get(body) as JsonSchema;
                    outputSide.push(schema);
                    content[type] = { schema };
                }
                emitted.content = content;
            } else if (response.alternatives !== undefined) {
                throw new Error(`${ERROR_PREFIX}${route.operationId}: response ${status} has alternatives but no body`);
            }
            operation.responses[status] = emitted;
        }
        (paths[route.path] ??= {})[route.method] = operation;
    }

    const inputIds = closure(inputSide, input.components);
    const outputIds = closure(outputSide, output.components);
    // A declared component no route reaches (nor anything it reaches) takes its response form.
    const declaredIds = closure(declared.map(schema => output.root.get(schema) as JsonSchema), output.components);
    const schemas: Partial<Record<string, JsonSchema>> = {};
    for (const id of [...new Set([...inputIds, ...outputIds, ...declaredIds])].sort()) {
        const fromInput = inputIds.has(id) ? input.components[id] : undefined;
        const fromOutput = outputIds.has(id) ? output.components[id] : undefined;
        if (fromInput !== undefined && fromOutput !== undefined && JSON.stringify(sortKeys(fromInput)) !== JSON.stringify(sortKeys(fromOutput))) {
            throw new Error(`${ERROR_PREFIX}component ${id} converts differently as a request and as a response; give each side its own id`);
        }
        schemas[id] = (fromOutput ?? fromInput ?? output.components[id]) as JsonSchema;
    }

    return {
        openapi: '3.1.0',
        info: options.info,
        servers: [...options.servers],
        tags: [...options.tags],
        paths,
        components: { schemas, securitySchemes: { ...options.securitySchemes } },
        security: options.security.map(requirement => ({ ...requirement })),
    };
}

function sortKeys(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(sortKeys);
    if (typeof value !== 'object' || value === null) return value;
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, sortKeys((value as JsonSchema)[key])]));
}

const KNOWN_SCHEME_KEYS = new Set(['type', 'in', 'name', 'description', 'scheme', 'bearerFormat']);

function validate({ routes, tags, securitySchemes, security }: DocumentOptions): void {
    const fail = (message: string): never => { throw new Error(`${ERROR_PREFIX}${message}`); };
    const declaredTags = new Set(tags.map(tag => tag.name));
    const schemeNames = new Set(Object.keys(securitySchemes));
    const checkSecurity = (where: string, requirements: readonly SecurityRequirement[]) => {
        for (const requirement of requirements) for (const name of Object.keys(requirement)) {
            if (!schemeNames.has(name)) fail(`${where} names security scheme ${name}, which the document does not declare`);
        }
    };
    checkSecurity('the global security', security);
    const operationIds = new Set<string>();
    const operations = new Set<string>();
    for (const route of routes) {
        if (operationIds.has(route.operationId)) fail(`operationId ${route.operationId} is declared twice`);
        operationIds.add(route.operationId);
        const key = `${route.method.toUpperCase()} ${route.path}`;
        if (operations.has(key)) fail(`${key} is declared twice`);
        operations.add(key);
        for (const tag of route.tags) if (!declaredTags.has(tag)) fail(`${route.operationId} has tag ${tag}, which the document does not declare`);
        if (route.security !== undefined) checkSecurity(route.operationId, route.security);
        const templated = [...route.path.matchAll(/\{([^}]+)\}/g)].map(match => match[1] as string).sort();
        const declared = Object.keys(route.params?.shape ?? {}).sort();
        if (templated.join() !== declared.join()) fail(`${route.operationId}: path ${route.path} has {${templated.join('}, {')}} but params declares ${declared.join(', ') || 'none'}`);
        if (Object.keys(route.responses).length === 0) fail(`${route.operationId} declares no response`);
        for (const key of Object.keys(route.extensions ?? {})) if (!key.startsWith('x-')) fail(`${route.operationId}: extension ${key} does not start with x-`);
    }
    for (const [name, scheme] of Object.entries(securitySchemes)) {
        for (const key of Object.keys(scheme)) {
            if (!KNOWN_SCHEME_KEYS.has(key) && !key.startsWith('x-')) fail(`security scheme ${name}: ${key} is neither a field nor an x- extension`);
        }
    }
}
