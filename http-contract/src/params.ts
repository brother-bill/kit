/**
 * The decided parameter codecs (libs/contracts/docs/zod-source-of-truth.md,
 * "The route format"). A path, query or header value is a string on the wire;
 * these decode it strictly, and the document builder types the parameter by
 * what it decodes to (`integer`, `boolean`).
 */
import { z } from 'zod';

/**
 * An integer parameter: the wire string `/^-?\d+$/`, decoded to a safe
 * integer. What Nest's `ParseIntPipe` accepts, without `z.coerce.number()`'s
 * extras (`''` is 0, `'1e3'`, `'0x10'` and `' 1'` are numbers). A codec, so a
 * typed client can encode the number it holds. `decoded` carries the
 * parameter's bounds: `intParam(z.int().min(1).max(100))`.
 */
export const intParam = (decoded: z.ZodInt = z.int()) => z.codec(z.string().regex(/^-?\d+$/), decoded, { decode: Number, encode: String });

/**
 * A number parameter: the wire string `/^-?\d+(\.\d+)?$/` (a plain
 * decimal), decoded to a finite number; `decoded` carries its bounds
 * (`z.number().min(0)`). No exponent, sign `+`, hex, blank or leading space,
 * which `z.coerce.number()` would all accept.
 */
export const numParam = (decoded: z.ZodNumber = z.number()) =>
    z.codec(z.string().regex(/^-?\d+(\.\d+)?$/), decoded, { decode: Number, encode: String });

/**
 * A boolean parameter: exactly `true` or `false`, case-sensitive, which is
 * api-time's `queryFlag()`. The default `z.stringbool()` also accepts `1`,
 * `yes`, `on` and any case.
 */
export const boolParam = () => z.stringbool({ truthy: ['true'], falsy: ['false'], case: 'sensitive' });
