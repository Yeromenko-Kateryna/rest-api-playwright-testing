import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import type { TestInfo } from '@playwright/test';
import { scenarioIdentity } from './auth';
import type { ScenarioGroup, SyntheticIdentity } from './auth';
import { cleanupOutcome } from './cleanup';
import { assertSyntheticRoute, scenarioGroups, SyntheticTarget } from './execution-boundary';
import type { SyntheticResponse, UserData } from './execution-boundary';
import { diagnostic, failureCode, SafetyError } from './redacted-reporter';
import type { Diagnostic } from './redacted-reporter';

type ScenarioId = typeof scenarioGroups[ScenarioGroup][number];
type Resource =
  | { state: 'pending' | 'rejected' | 'unresolved'; operation: string }
  | { state: 'owned' | 'deleted' | 'delete-failed'; operation: string; id: number };

export async function assertEmptyDeleteBody(response: SyntheticResponse): Promise<void> {
  const deleteBody = await response.body();
  expect(deleteBody.length).toBe(0);
}

export class Lifecycle {
  private readonly context: ReturnType<SyntheticTarget['open']>;
  private readonly identity: SyntheticIdentity;
  private resource?: Resource;
  private issue?: Diagnostic;
  readonly group: ScenarioGroup;

  constructor(private readonly id: ScenarioId, private readonly target: SyntheticTarget, account: string) {
    const group = (Object.keys(scenarioGroups) as ScenarioGroup[])
      .find(key => (scenarioGroups[key] as readonly string[]).includes(id));
    if (!group) throw new SafetyError('ADMISSION_REFUSED');
    this.group = group;
    this.context = target.open(account);
    this.identity = scenarioIdentity(group, id === 'API-AUTH-002');
  }

  email(prefix: string): string {
    return `${prefix}-${this.context.execution}@example.invalid`;
  }

  get(path: string) { return this.target.send(this.context, this.identity, 'GET', path); }

  assertCreateStatus(response: SyntheticResponse): void {
    const expected = this.group === 'negative-auth' ? 401 :
      this.id === 'API-USERS-007' || this.id === 'API-USERS-008' ? 422 : 201;
    expect(response.status()).toBe(expected);
  }

  async create(data: UserData): Promise<SyntheticResponse> {
    if (this.group === 'public' || this.resource) throw new SafetyError('MUTATION_BLOCKED');
    const operation = randomUUID();
    this.target.beginMutation(this.context);
    this.resource = { state: 'pending', operation };

    try {
      const response = await this.target.send(this.context, this.identity, 'POST', 'users', data, operation);
      if (this.target.rejected(operation)) {
        this.resource = { state: 'rejected', operation };
        return response;
      }
      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        this.unresolved(operation, 'CREATE_UNRESOLVED');
        return response;
      }
      const id = typeof payload === 'object' && payload !== null && 'id' in payload ? payload.id : undefined;
      if (typeof id === 'number' && Number.isSafeInteger(id) && id > 0 &&
          this.target.owns(this.context, operation, id) && this.target.canRecover(this.identity)) {
        this.resource = { state: 'owned', operation, id };
      } else {
        this.unresolved(operation, 'OWNERSHIP_UNVERIFIED');
      }
      return response;
    } catch {
      this.unresolved(operation, 'CREATE_UNRESOLVED');
      throw new SafetyError('CREATE_TRANSPORT');
    } finally {
      this.target.endMutation(this.context);
    }
  }

  private unresolved(operation: string, issue: Diagnostic): void {
    this.resource = { state: 'unresolved', operation };
    this.issue = issue;
    this.target.markUnresolved(this.context);
  }

  async update(method: 'PATCH' | 'PUT', id: number, data: UserData): Promise<SyntheticResponse> {
    const resource = this.resource;
    if (resource?.state !== 'owned' || resource.id !== id || this.identity !== 'synthetic') {
      throw new SafetyError('MUTATION_BLOCKED');
    }
    this.target.beginMutation(this.context);
    try {
      return await this.target.send(this.context, this.identity, method, `users/${id}`, data, resource.operation);
    } finally {
      this.target.endMutation(this.context);
    }
  }

  async deleteOwned(id: number): Promise<SyntheticResponse> {
    this.target.beginMutation(this.context);
    try {
      return await this.dispose(id);
    } finally {
      this.target.endMutation(this.context);
    }
  }

  private async dispose(id: number): Promise<SyntheticResponse> {
    const resource = this.resource;
    if (resource?.state !== 'owned' || resource.id !== id ||
        !this.target.owns(this.context, resource.operation, id) || !this.target.canRecover(this.identity)) {
      throw new SafetyError('MUTATION_BLOCKED');
    }

    // Consume the sole DELETE attempt before dispatch. A failure cannot schedule another DELETE.
    this.resource = { ...resource, state: 'delete-failed' };
    let response: SyntheticResponse;
    try {
      response = await this.target.send(
        this.context, 'synthetic', 'DELETE', `users/${id}`, undefined, resource.operation);
    } catch {
      this.issue = 'DELETE_TRANSPORT';
      this.target.markUnresolved(this.context);
      throw new SafetyError(this.issue);
    }
    const outcome = cleanupOutcome(response.status(), this.target.absenceVisible(this.context, resource.operation, id));
    if (outcome === 'DELETE_CONFIRMED' || outcome === 'DELETE_ABSENCE_CONFIRMED') {
      this.resource = { ...resource, state: 'deleted' };
    } else {
      this.issue = outcome;
      this.target.markUnresolved(this.context);
    }
    return response;
  }

  async finish(): Promise<Diagnostic | undefined> {
    if (this.resource?.state === 'owned') {
      try {
        await this.dispose(this.resource.id);
      } catch {
        // dispose records categorized transport failures; an impossible guard failure also fails closed.
        this.issue ??= 'OWNERSHIP_UNVERIFIED';
        this.target.markUnresolved(this.context);
      }
    }
    return this.issue;
  }
}

type Attach = (name: string, options: { body: string; contentType: string }) => Promise<void>;
type Body = (api: Lifecycle) => Promise<void>;

export async function runScenario(api: Lifecycle, attach: Attach, body: Body): Promise<void> {
  let primary: Diagnostic | undefined;
  try {
    await body(api);
  } catch (error) {
    primary = failureCode(error);
  }
  const cleanup = await api.finish();
  let attachment: Diagnostic | undefined;
  if (cleanup) {
    try {
      await attach('cleanup-failure', { body: diagnostic(cleanup), contentType: 'text/plain' });
    } catch {
      attachment = 'ATTACHMENT_FAILED';
    }
  }
  if (primary) throw new SafetyError(primary, cleanup === primary ? undefined : cleanup, attachment);
  if (cleanup) throw new SafetyError(cleanup, undefined, attachment);
}

export function requireRoute(info: TestInfo, group: ScenarioGroup | 'verification'): void {
  assertSyntheticRoute(info.config, info.project);
  if (info.project.name !== group) throw new SafetyError('ADMISSION_REFUSED');
}

export function scenario(id: ScenarioId, title: string, body: Body): void {
  test(`${id} - ${title}`, async ({}, info) => {
    assertSyntheticRoute(info.config, info.project);
    const target = new SyntheticTarget();
    const api = new Lifecycle(id, target, target.newAccount());
    requireRoute(info, api.group);
    await runScenario(api, info.attach.bind(info), body);
  });
}
