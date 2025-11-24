import { createAngularConfig } from '../../eslint.angular-base.config.mjs';

export default createAngularConfig({
    prefix: 'lib',
    tsconfigRootDir: import.meta.dirname,
});
