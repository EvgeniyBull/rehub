import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['public/api-types.d.ts', 'node_modules/**', 'data/**'] },
  { files: ['src/**/*.mjs','scripts/**/*.mjs','test/**/*.mjs','test-browser/**/*.mjs'],
    languageOptions: { globals: globals.node }, rules: js.configs.recommended.rules },
  { files: ['public/**/*.js'],
    languageOptions: { globals: globals.browser }, rules: js.configs.recommended.rules }
];

