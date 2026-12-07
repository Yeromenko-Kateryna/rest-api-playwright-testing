import type { FullConfig, FullResult, Reporter, Suite, TestCase, TestError, TestResult } from '@playwright/test/reporter';

const codes = [
  'ADMISSION_REFUSED', 'ASSERTION', 'TEST_FAILURE', 'RUNNER_FAILURE', 'WORKER_OUTPUT_SUPPRESSED',
  'RESPONSE_INVALID', 'CREATE_TRANSPORT', 'CREATE_UNRESOLVED', 'OWNERSHIP_UNVERIFIED',
  'MUTATION_BLOCKED', 'DELETE_VISIBILITY_UNKNOWN', 'DELETE_FORBIDDEN', 'DELETE_RATE_LIMITED',
  'DELETE_TRANSPORT', 'DELETE_UNEXPECTED_STATUS', 'ATTACHMENT_FAILED',
] as const;
export type Diagnostic = typeof codes[number];

const allowed = new Set<string>(codes);
export const diagnostic = (...outcomes: Diagnostic[]): string =>
  `[R02:${outcomes.filter(outcome => allowed.has(outcome)).join(',')}]`;

export class SafetyError extends Error {
  constructor(readonly primary: Diagnostic, readonly secondary?: Diagnostic, readonly attachment?: Diagnostic) {
    super(diagnostic(primary, ...[secondary, attachment].filter((code): code is Diagnostic => code !== undefined)));
    this.name = 'SafetyError';
  }
}

export function failureCode(error: unknown): Diagnostic {
  if (error instanceof SafetyError) return error.primary;
  if (error instanceof Error && 'matcherResult' in error) return 'ASSERTION';
  return 'TEST_FAILURE';
}

function safeDiagnostic(input: string | undefined, fallback: Diagnostic): string {
  // Never emit arbitrary messages, stacks, snippets, nested causes or payloads.
  const entries = /^\[R02:([A-Z_,]+)\]$/.exec(input ?? '')?.[1].split(',');
  return entries?.every(entry => allowed.has(entry)) ? diagnostic(...entries as Diagnostic[]) : diagnostic(fallback);
}

type OutputTest = Pick<TestCase, 'title' | 'expectedStatus'>;
type OutputResult = Pick<TestResult, 'status' | 'errors' | 'attachments'>;
type Output = Pick<Console, 'log' | 'error'>;

export default class RedactedReporter implements Reporter {
  constructor(_options?: object, private readonly output: Output = console) {}
  private passed = 0;
  private failed = 0;
  private skipped = 0;
  private expectedFailures = 0;

  onBegin(_: FullConfig, suite: Suite): void {
    const selected = suite.allTests();
    this.output.log(`Running ${selected.length} selected tests`);
    for (const project of ['public', 'negative-auth', 'token-required']) {
      const ids = selected.filter(test => test.parent.project()?.name === project)
        .map(test => /^API-(?:USERS|AUTH|CRUD)-\d{3}\b/.exec(test.title)?.[0])
        .filter((id): id is string => id !== undefined);
      if (ids.length > 0) this.output.log(`${project} (${ids.length}): ${ids.join(', ')}`);
    }
  }

  onTestEnd(test: OutputTest, result: OutputResult): void {
    if (result.status === 'skipped') this.skipped += 1;
    else if (result.status !== test.expectedStatus) this.failed += 1;
    else if (result.status === 'failed') this.expectedFailures += 1;
    else this.passed += 1;

    if (result.errors.length === 0) return;
    const id = /^API-(?:USERS|AUTH|CRUD)-\d{3}\b/.exec(test.title)?.[0] ?? 'verification';
    for (const error of result.errors) this.output.error(`${id} ${safeDiagnostic(error.message, 'TEST_FAILURE')}`);
    for (const attachment of result.attachments) {
      if (attachment.name === 'cleanup-failure' && attachment.body) {
        this.output.error(`${id} cleanup ${safeDiagnostic(attachment.body.toString(), 'TEST_FAILURE')}`);
      }
    }
  }

  onError(error: TestError): void {
    this.output.error(safeDiagnostic(error.message, 'RUNNER_FAILURE'));
  }

  onStdOut(_chunk: string | Buffer): void { this.output.log(diagnostic('WORKER_OUTPUT_SUPPRESSED')); }
  onStdErr(_chunk: string | Buffer): void { this.output.error(diagnostic('WORKER_OUTPUT_SUPPRESSED')); }

  onEnd(result: FullResult): void {
    this.output.log(`${this.passed} passed, ${this.failed} unexpected, ${this.skipped} skipped, ${this.expectedFailures} expected failures (${result.status})`);
  }
}
