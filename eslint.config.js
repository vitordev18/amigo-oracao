import tseslint from 'typescript-eslint';

// web/ has its own ESLint config; src/ (CLI) is not linted.
export default tseslint.config(
  { ignores: ['web/**', 'src/**', 'tests/**', '.vercel/**'] },
  ...tseslint.configs.recommended,
);
