import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: [
      '.next/**/*',
      'dist/**/*',
      'node_modules/**/*',
      'app/**/*',
      'components/**/*',
      'context/**/*',
      'lib/**/*',
      'types/**/*',
    ],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
