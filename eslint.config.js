import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import sonarjs from 'eslint-plugin-sonarjs'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

// Quality rules start as warnings so they surface improvements without failing lint.
const asWarnings = (configs) =>
  Object.fromEntries(
    [configs]
      .flat()
      .flatMap((c) => Object.entries(c.rules ?? {}))
      .filter(([, level]) => level !== 'off' && level !== 0)
      .map(([rule]) => [rule, 'warn']),
  )

export default defineConfig([
  globalIgnores(['dist', 'android', 'catalog-source', '.tmp-campaign-fixtures', 'reports']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
      sonarjs.configs.recommended,
    ],
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      // Leading underscore marks intentionally unused names (omit-by-rest, placeholder params).
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
          destructuredArrayIgnorePattern: '^_',
          ignoreRestSiblings: true,
        },
      ],
      ...asWarnings(sonarjs.configs.recommended),
      // Already covered by @typescript-eslint/no-unused-vars and noUnusedLocals.
      'sonarjs/no-unused-vars': 'off',
      'sonarjs/unused-import': 'off',
    },
  },
  // Type-aware rules for app code (covered by tsconfig.app.json).
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [tseslint.configs.recommendedTypeCheckedOnly],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: asWarnings(tseslint.configs.recommendedTypeCheckedOnly),
  },
])
