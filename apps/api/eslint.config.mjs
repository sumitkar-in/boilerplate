// @ts-check
import eslint from '@eslint/js';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const ALL_MODULES = [
  'bpql',
  'calendar',
  'departments',
  'documents',
  'employees',
  'knowledge-bot',
  'notes',
  'notifications',
  'tasks',
  'visitors',
  'crm',
  'accounting',
  'people',
  'payroll',
  'leave',
];
// Business modules: other modules are reachable only through their index.ts
// (public service/types) or domain events, never their internals. See docs/FOLDER-STRUCTURE.md.
const BUSINESS_MODULES = ['crm', 'accounting', 'people', 'payroll'];
const MONEY_NAMES =
  '/amount|price|total|tax|fee|balance|gross|net|salary|wage|cost/i';

export default tseslint.config(
  {
    ignores: ['eslint.config.mjs'],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  eslintPluginPrettierRecommended,
  {
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.jest,
      },
      sourceType: 'commonjs',
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-floating-promises': 'warn',
      '@typescript-eslint/no-unsafe-argument': 'warn',
      // Generated module stubs (see scripts/generators/_templates/) take
      // TenantContext and similar params ahead of having a real query to use
      // them in yet — prefix with `_` once intentionally unused for now.
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'prettier/prettier': ['error', { endOfLine: 'auto' }],
    },
  },
  ...BUSINESS_MODULES.map((self) => ({
    files: [`src/modules/${self}/**/*.ts`],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: `^(\\.\\./)+(?!${self}/)(${ALL_MODULES.join('|')})/(?!index$).+`,
              message:
                'Import another module only through its index.ts (public service) or use a domain event.',
            },
          ],
        },
      ],
    },
  })),
  {
    // core is cross-cutting and never knows which business module is running.
    files: ['src/core/**/*.ts'],
    ignores: ['**/*.spec.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '(^|/)modules/',
              message: 'core/ must not import from modules/.',
            },
          ],
        },
      ],
    },
  },
  {
    // R-14: tunables belong in config, tenant settings or rule data, not inline. Warnings until R-1 to R-13 are
    // done, then errors. 0, 1, -1 and 2 (halving, pairs) are allowed.
    files: ['src/modules/**/domain/**/*.ts', 'src/modules/**/*.service.ts'],
    ignores: ['**/*.spec.ts'],
    rules: {
      'no-magic-numbers': [
        'warn',
        {
          ignore: [0, 1, -1, 2],
          ignoreArrayIndexes: true,
          ignoreDefaultValues: true,
          enforceConst: true,
        },
      ],
    },
  },
  {
    // Rule M1: no `number` for money. Scoped to code that owns money, so existing
    // list envelopes (`total: number`) are untouched.
    files: [
      'src/core/money/**/*.ts',
      ...BUSINESS_MODULES.map((m) => `src/modules/${m}/**/*.ts`),
    ],
    ignores: ['**/*.spec.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...['PropertyDefinition', 'TSPropertySignature', 'Identifier'].map(
          (node) => ({
            selector:
              node === 'Identifier'
                ? `Identifier[name=${MONEY_NAMES}] > TSTypeAnnotation TSNumberKeyword`
                : `${node}[key.name=${MONEY_NAMES}] TSNumberKeyword`,
            message:
              'Money must be bigint minor units (see docs/architecture/MONEY.md M1), not number.',
          }),
        ),
      ],
    },
  },
  {
    // Unit/e2e tests: supertest response bodies and hand-rolled jest mocks
    // are inherently loosely-typed (`any`) — the strict no-unsafe-* rules
    // from recommendedTypeChecked add noise without catching real bugs here.
    files: ['**/*.spec.ts', 'test/**/*.ts'],
    rules: {
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      // Needed to require() migration-runner.js (plain CommonJS, shared
      // with the CLI scripts) and to jest.isolateModules() a fresh copy of
      // a module with a different env var — both test-only necessities.
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
);
