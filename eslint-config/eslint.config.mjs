import tseslint from 'typescript-eslint';
import baseConfig from '../eslint.config.mjs';

// Plain ESM run by Node (the configs, the plugin's rules and their tests):
// the kit root's config, with Node's globals declared.
export default tseslint.config(...baseConfig, {
    files: ['**/*.mjs'],
    languageOptions: {
        globals: { console: 'readonly', process: 'readonly', URL: 'readonly' },
    },
});
