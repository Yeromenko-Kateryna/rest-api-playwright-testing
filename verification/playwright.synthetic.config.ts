import { defineConfig } from '@playwright/test';
import { assertSafeLauncher, assertSyntheticMode, safeReporter, scenarioSelection } from '../tests/helpers/execution-boundary';

assertSyntheticMode(process.env.R02_MODE);
assertSafeLauncher(process.argv.slice(2), process.env.PW_TEST_REPORTER, process.env.PWDEBUG);

const originals = '**/tests/users-*.spec.ts';

export default defineConfig({
  testDir: '..',
  preserveOutput: 'never',
  reporter: [[safeReporter]],
  retries: 0,
  workers: 1,
  use: { trace: 'off', screenshot: 'off', video: 'off' },
  projects: [
    { name: 'public', testMatch: originals, grep: scenarioSelection('public') },
    { name: 'negative-auth', testMatch: originals, grep: scenarioSelection('negative-auth') },
    { name: 'token-required', testMatch: originals, grep: scenarioSelection('token-required') },
    { name: 'verification', testMatch: '**/verification/r02-safety.synthetic.spec.ts' },
  ],
});
