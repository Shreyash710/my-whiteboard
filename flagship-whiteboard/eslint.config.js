import js from '@eslint/js'
import ts from 'typescript-eslint'
import globals from 'globals'

export default [
  { ignores: ['dist/**', 'release/**', 'public/pdf/**', 'test-results/**'] },
  js.configs.recommended,
  { files: ['tests/*.ts'], rules: { 'no-empty-pattern': 'off' } },
  ...ts.configs.recommended,
  { files: ['**/*.cjs'], languageOptions: { globals: globals.node },
    rules: { '@typescript-eslint/no-require-imports': 'off' } },
]
