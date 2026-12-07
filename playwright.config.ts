import { SafetyError } from './tests/helpers/redacted-reporter';

// Default entrypoints are disabled. The separately admitted in-process suite
// has its own explicit configuration and guarded test callbacks.
throw new SafetyError('ADMISSION_REFUSED');
