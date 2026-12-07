import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import type { FullConfig, TestInfo } from '@playwright/test';
import type { SyntheticIdentity } from './auth';
import { SafetyError } from './redacted-reporter';

export const syntheticConfig = resolve(__dirname, '../../verification/playwright.synthetic.config.ts');
export const safeReporter = resolve(__dirname, 'redacted-reporter.ts');

export function assertSyntheticMode(mode: string | undefined): void {
  if (mode !== 'synthetic') throw new SafetyError('ADMISSION_REFUSED');
}

export function assertSafeLauncher(
  args: readonly string[], extraReporter: string | undefined, debug: string | undefined,
): void {
  if (extraReporter || debug || args.some(arg =>
    /^(?:--reporter|--debug|--ui(?:-host|-port)?)(?:=|$)/.test(arg) || arg === 'run-test-server')) {
    throw new SafetyError('ADMISSION_REFUSED');
  }
}

export function assertSyntheticRoute(config: FullConfig, project: TestInfo['project']): void {
  assertSyntheticMode(process.env.R02_MODE);
  assertSafeLauncher(process.argv.slice(2), process.env.PW_TEST_REPORTER, process.env.PWDEBUG);
  if (config.configFile !== syntheticConfig || config.reporter.length !== 1 ||
      config.reporter[0][0] !== safeReporter || project.retries !== 0 || project.repeatEach !== 1 ||
      project.use.trace !== 'off' || project.use.video !== 'off' || project.use.screenshot !== 'off') {
    throw new SafetyError('ADMISSION_REFUSED');
  }
}

export const scenarioGroups = {
  public: ['API-USERS-001', 'API-USERS-002', 'API-USERS-004', 'API-USERS-005', 'API-USERS-006'],
  'negative-auth': ['API-AUTH-001', 'API-AUTH-002'],
  'token-required': [
    'API-USERS-003', 'API-USERS-007', 'API-USERS-008', 'API-USERS-009',
    'API-USERS-010', 'API-USERS-011', 'API-USERS-012', 'API-CRUD-001',
  ],
} as const;

export const scenarioSelection = (group: keyof typeof scenarioGroups): RegExp =>
  new RegExp(`\\b(?:${scenarioGroups[group].join('|')})\\b`);

export type UserData = { name?: string; email?: string; gender?: string; status?: string };
type User = UserData & { id: number };
type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
type Context = Readonly<{ account: string; execution: string }>;
type Owner = Context & { operation: string };
type Call = { method: Method; path: string; identity: SyntheticIdentity; context: Context; operation?: string };
type CreationFault = 'lost' | 'malformed' | 'absent-id' | 'invalid-id' | 'unrelated-id';
export type SyntheticFaults = {
  postStatus?: number;
  creation?: CreationFault;
  deleteStatus?: number;
  deleteVisibleAbsent?: boolean;
  deleteBody?: string;
  deleteError?: Error;
  allowNegativeRecovery?: boolean;
};
export const unrelatedId = 1;

export class SyntheticResponse {
  constructor(
    private readonly code: number,
    // These are in-process fixtures for the original, heterogeneous JSON contracts.
    private readonly payload: unknown,
    private readonly responseHeaders = { 'content-type': 'application/json' },
    private readonly malformed = false,
    private readonly rawBody = '',
  ) {}

  status() { return this.code; }
  headers(): Record<string, string> { return this.responseHeaders; }
  // Match Playwright's JSON accessor for the original scenario assertions.
  async json(): Promise<any> {
    if (this.malformed) throw new SafetyError('RESPONSE_INVALID');
    return structuredClone(this.payload);
  }
  async body() { return Buffer.from(this.rawBody); }
}

export class SyntheticTarget {
  readonly #calls: Call[] = [];
  readonly #users = new Map<number, User>([
    [unrelatedId, { id: unrelatedId, name: 'Unrelated fixture', email: 'unrelated@example.invalid', gender: 'female', status: 'active' }],
    ...Array.from({ length: 14 }, (_, offset): [number, User] => {
      const id = offset + 2;
      return [id, { id, name: `Fixture ${id}`, email: `fixture-${id}@example.invalid`, gender: 'female', status: 'active' }];
    }),
  ]);
  readonly #owners = new Map<number, Owner>();
  readonly #rejected = new Set<string>();
  readonly #blocked = new Set<string>();
  readonly #busy = new Set<string>();
  readonly #accounts = new Set<string>();
  readonly #contexts = new WeakSet<Context>();
  #nextId = 16;

  constructor(private readonly faults: SyntheticFaults = {}) {}

  newAccount(): string {
    const account = randomUUID();
    this.#accounts.add(account);
    return account;
  }

  open(account: string): Context {
    if (!this.#accounts.has(account)) throw new SafetyError('ADMISSION_REFUSED');
    const context = Object.freeze({ account, execution: randomUUID() });
    this.#contexts.add(context);
    return context;
  }

  // Independent observations of the fake state and the actual transport calls.
  calls() { return this.#calls.map(call => ({ ...call })); }
  state() { return Array.from(this.#users.values(), user => ({ ...user })); }
  ownership() { return Array.from(this.#owners, ([id, owner]) => ({ id, ...owner })); }

  beginMutation(context: Context): void {
    if (this.#blocked.has(context.account) || this.#busy.has(context.account)) {
      throw new SafetyError('MUTATION_BLOCKED');
    }
    this.#busy.add(context.account);
  }

  endMutation(context: Context): void { this.#busy.delete(context.account); }
  markUnresolved(context: Context): void { this.#blocked.add(context.account); }

  owns(context: Context, operation: string, id: number): boolean {
    const owner = this.#owners.get(id);
    return owner?.account === context.account && owner.execution === context.execution &&
      owner.operation === operation;
  }

  canRecover(identity: SyntheticIdentity): boolean {
    return identity === 'synthetic' || this.faults.allowNegativeRecovery === true;
  }

  rejected(operation: string): boolean { return this.#rejected.has(operation); }

  absenceVisible(context: Context, operation: string, id: number): boolean {
    return this.owns(context, operation, id) && this.faults.deleteVisibleAbsent === true &&
      !this.#users.has(id);
  }

  async send(context: Context, identity: SyntheticIdentity, method: Method, path: string,
    data?: UserData, operation?: string): Promise<SyntheticResponse> {
    if (!this.#contexts.has(context)) throw new SafetyError('ADMISSION_REFUSED');
    const resource = /^users\/(\d+)$/.exec(path);
    const id = resource ? Number(resource[1]) : undefined;
    if (method === 'POST' && (!operation || path !== 'users' ||
        !this.#busy.has(context.account) || this.#blocked.has(context.account))) {
      throw new SafetyError('MUTATION_BLOCKED');
    }
    if (method !== 'GET' && method !== 'POST' &&
        (identity !== 'synthetic' || !operation || id === undefined || !this.owns(context, operation, id))) {
      throw new SafetyError('MUTATION_BLOCKED');
    }
    if ((method === 'PATCH' || method === 'PUT') &&
        (!this.#busy.has(context.account) || this.#blocked.has(context.account))) {
      throw new SafetyError('MUTATION_BLOCKED');
    }
    this.#calls.push({ method, path, identity, context, operation });

    if (method === 'POST') {
      return this.create(context, identity, operation!, data ?? {});
    }
    if (method === 'GET') {
      if (id === undefined) return this.collection(path);
      const user = this.#users.get(id);
      return user ? new SyntheticResponse(200, user) :
        new SyntheticResponse(404, { message: 'Resource not found' });
    }
    if (method === 'DELETE') {
      if (this.faults.deleteError) throw this.faults.deleteError;
      const status = this.faults.deleteStatus ?? 204;
      if (status === 204 || (status === 404 && this.faults.deleteVisibleAbsent)) this.#users.delete(id!);
      return new SyntheticResponse(status, null, {}, false, this.faults.deleteBody);
    }
    const current = this.#users.get(id!);
    if (!current) return new SyntheticResponse(404, { message: 'Resource not found' });
    const updated = { ...(method === 'PATCH' ? current : {}), ...data, id: id! };
    this.#users.set(id!, updated);
    return new SyntheticResponse(200, updated);
  }

  private create(context: Context, identity: SyntheticIdentity, operation: string, data: UserData) {
    if (this.faults.postStatus === undefined) {
      let rejection: SyntheticResponse | undefined;
      if (identity !== 'synthetic') {
        rejection = new SyntheticResponse(401, { message: 'Authentication failed' });
      } else if (!data.email) {
        rejection = new SyntheticResponse(422, [{ field: 'email', message: "can't be blank" }]);
      } else if (data.gender !== 'female' && data.gender !== 'male') {
        rejection = new SyntheticResponse(422, [{ field: 'gender', message: "can't be blank, can be male of female" }]);
      }
      if (rejection) {
        this.#rejected.add(operation);
        return rejection;
      }
    }

    const id = this.#nextId++;
    const user = { ...data, id };
    this.#users.set(id, user);
    this.#owners.set(id, { ...context, operation });
    if (this.faults.creation === 'lost') throw new SafetyError('CREATE_TRANSPORT');
    const status = this.faults.postStatus ?? 201;
    switch (this.faults.creation) {
      case 'malformed': return new SyntheticResponse(status, null, undefined, true);
      case 'absent-id': return new SyntheticResponse(status, data);
      case 'invalid-id': return new SyntheticResponse(status, { ...data, id: 'invalid' });
      case 'unrelated-id': return new SyntheticResponse(status, { ...data, id: unrelatedId });
      default: return new SyntheticResponse(status, user);
    }
  }

  private collection(path: string) {
    const params = new URLSearchParams(path.split('?')[1]);
    const page = Number(params.get('page') ?? '1');
    const limit = Number(params.get('per_page') ?? '10');
    const users = this.state().filter(user =>
      (!params.has('status') || user.status === params.get('status')) &&
      (!params.has('gender') || user.gender === params.get('gender')));
    return new SyntheticResponse(200, users.slice((page - 1) * limit, page * limit), {
      'content-type': 'application/json',
      'x-pagination-page': String(page), 'x-pagination-limit': String(limit),
      'x-pagination-total': String(users.length), 'x-pagination-pages': String(Math.ceil(users.length / limit)),
    });
  }
}
