// ESLint catches bugs Prettier can't — e.g. unused vars, missing await, unsafe `any`.
// We layer plugins:
//   - @typescript-eslint: TS-aware rules (replaces the JS-only base)
//   - import: detects circular imports and bad import paths
//   - prettier (config, not plugin): turns OFF rules that conflict with Prettier
module.exports = {
  root: true,
  parser: '@typescript-eslint/parser',
  parserOptions: {
    ecmaVersion: 2022,
    sourceType: 'module',
    // 'project' enables type-aware linting (slower, but catches real bugs like
    // floating promises). Each workspace points to its own tsconfig.
    project: ['./tsconfig.base.json', './apps/*/tsconfig.json', './packages/*/tsconfig.json'],
    tsconfigRootDir: __dirname,
  },
  plugins: ['@typescript-eslint', 'import'],
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended-type-checked',
    'plugin:@typescript-eslint/stylistic-type-checked',
    'plugin:import/recommended',
    'plugin:import/typescript',
    'prettier', // Must come last so it can disable conflicting rules.
  ],
  settings: {
    'import/resolver': {
      typescript: { project: ['./apps/*/tsconfig.json', './packages/*/tsconfig.json'] },
    },
  },
  rules: {
    // === Real bugs — keep strict ============================================
    '@typescript-eslint/no-floating-promises': 'error',
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    'import/order': [
      'error',
      {
        groups: ['builtin', 'external', 'internal', 'parent', 'sibling', 'index'],
        'newlines-between': 'always',
        alphabetize: { order: 'asc', caseInsensitive: true },
      },
    ],

    // === Relaxed: rules whose strict form fights idiomatic React + Fastify ===
    // React event handlers commonly are async — the framework ignores the
    // returned promise, so the strict rule fires constantly without catching
    // anything real. Same for Fastify lifecycle hooks.
    '@typescript-eslint/no-misused-promises': [
      'error',
      { checksVoidReturn: false },
    ],
    // Fastify route plugins are `export async function foo(app)` even without
    // top-level awaits, because the registration API expects a Promise return.
    '@typescript-eslint/require-await': 'off',

    // === Relaxed: CJS interop + library types =============================
    // bcrypt, nodemailer, jsonwebtoken, prom-client export via module.exports.
    // TypeScript's esModuleInterop makes `import x from "cjs"` work at runtime,
    // but eslint-plugin-import can't see through the .d.ts shim.
    'import/default': 'off',
    // Same root cause: `default.foo` access on a CJS module gets flagged
    // even though TS interop makes it work. Off everywhere.
    'import/no-named-as-default-member': 'off',
    // Type-only re-imports from the same module (e.g. `import type X` plus
    // a value import) get flagged as duplicates — they're not at runtime.
    'import/no-duplicates': 'off',
    // TanStack Query / React Hook Form type their errors as unknown, so any
    // `err.foo` access without an explicit narrowing trips these rules. We
    // already use `err instanceof ApiError` narrowing where it matters; the
    // remaining noise isn't worth either annotating or losing the readability.
    '@typescript-eslint/no-unsafe-assignment': 'off',
    '@typescript-eslint/no-unsafe-member-access': 'off',
    '@typescript-eslint/no-unsafe-call': 'off',
    '@typescript-eslint/no-unsafe-argument': 'off',
    '@typescript-eslint/no-unsafe-return': 'off',
  },
  ignorePatterns: ['dist', 'build', 'node_modules', 'coverage', '*.config.*', '.eslintrc.cjs'],
};
