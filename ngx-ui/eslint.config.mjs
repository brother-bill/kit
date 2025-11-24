import { createAngularConfig } from '../../eslint.angular-base.config.mjs';
import a11yConfig from '../../eslint.angular-a11y.config.mjs';

export default createAngularConfig({
    prefix: 'lib',
    tsconfigRootDir: import.meta.dirname,
    includeA11y: true,
    a11yConfig,
});
