import { createAngularConfig } from '../eslint.angular.config.mjs';

export default createAngularConfig({
    prefix: 'lib',
    tsconfigRootDir: import.meta.dirname,
});
