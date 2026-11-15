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
 * typed client can encode the number it holds.
 */
export const intParam = () => z.codec(z.string().regex(/^-?\d+$/), z.int(), { decode: Number, encode: String });

/**
 * A boolean parameter: exactly `true` or `false`, case-sensitive, which is
 * api-time's `queryFlag()`. The default `z.stringbool()` also accepts `1`,
 * `yes`, `on` and any case.
 */
export const boolParam = () => z.stringbool({ truthy: ['true'], falsy: ['false'], case: 'sensitive' });
