
import { defineConfig, globalIgnores } from 'eslint/config';

import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

// ======================================================
// ZIMCALCULATOR - SAFESPACE ESLINT CONFIGURATION
// ======================================================

const eslintConfig = defineConfig([
  // Next.js recommended Core Web Vitals rules
  ...nextVitals,

  // Next.js TypeScript rules
  ...nextTs,

  // Project-specific rules
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'warn',

      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
    },
  },

  // Files and directories ESLint should ignore
  globalIgnores([
    // Next.js generated files
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',

    // Dependencies
    'node_modules/**',

    // Generated coverage and reports
    'coverage/**',

    // Deployment output
    '.vercel/**',
  ]),
]);

export default eslintConfig;