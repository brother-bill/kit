/**
 * @singularity/http-contract: HTTP routes as zod schemas, and the OpenAPI 3.1
 * document built from them, and the typed request a client builds from one
 * (`routeRequest`). zod-only (a peer) and nothing else, so any contract
 * library can describe its service's routes with it: libs/contracts for
 * api-time, and in time discord-bot's and pmd-world's (README.md).
 */
export {
    defineRoute,
    requirementsOf,
    routeBody,
    type ExtensionKey,
    type HttpMethod,
    type MediaType,
    type ParameterObject,
    type RouteBody,
    type RouteDefinition,
    type RouteInput,
    type RouteResponse,
    type RouteResult,
    type SecurityRequirement,
    type StatusCode,
    type SuccessStatus,
} from './route';
export {
    buildOpenApiDocument,
    componentUri,
    type DocumentOptions,
    type Extensions,
    type JsonSchema,
    type OpenApiDocument,
    type OpenApiHeader,
    type OpenApiInfo,
    type OpenApiOperation,
    type OpenApiParameter,
    type OpenApiResponse,
    type OpenApiServer,
    type OpenApiTag,
    type SecuritySchemeObject,
} from './document';
export { boolParam, intParam, numParam } from './params';
export { routeRequest, type QueryValue, type RouteRequest, type RouteRequestInput } from './request';
export { doc } from './text';
