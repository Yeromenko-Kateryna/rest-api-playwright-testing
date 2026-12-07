import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import {
  assertSafeLauncher, assertSyntheticMode, assertSyntheticRoute, scenarioGroups, scenarioSelection, SyntheticTarget, unrelatedId,
} from '../tests/helpers/execution-boundary';
import RedactedReporter from '../tests/helpers/redacted-reporter';
import { assertEmptyDeleteBody, Lifecycle, requireRoute, runScenario } from '../tests/helpers/lifecycle';
import type { UserData } from '../tests/helpers/execution-boundary';

const sentinel = ['R02', 'SYNTHETIC', 'DIAGNOSTIC', 'SENTINEL'].join('_');
const payload = { name: 'Owned fixture', email: 'owned@example.invalid', gender: 'female', status: 'active' };
const discardAttachment = async () => {};
const methods = (target: SyntheticTarget) => target.calls().map(call => [call.method, call.path]);
const createdIds = (target: SyntheticTarget, before: ReturnType<SyntheticTarget['state']>) => {
  const initialIds = new Set(before.map(user => user.id));
  return target.state().filter(user => !initialIds.has(user.id)).map(user => user.id);
};

test.beforeEach(({}, info) => requireRoute(info, 'verification'));

test('RV-03 reporter writes safe categories across diagnostic callbacks', async () => {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const reporter = new RedactedReporter({}, {
    log: (line: string) => stdout.push(line),
    error: (line: string) => stderr.push(line),
  });
  const raw = { message: sentinel, stack: sentinel, cause: { message: `Bearer ${sentinel}` } };
  reporter.onError(raw);
  reporter.onStdOut(Buffer.from(sentinel));
  reporter.onStdErr(`Bearer ${sentinel}`);
  reporter.onTestEnd({ title: `unsafe title ${sentinel}`, expectedStatus: 'passed' }, {
    status: 'failed',
    errors: [raw, { message: '[R02:ASSERTION,DELETE_TRANSPORT]' }],
    attachments: [
      { name: 'cleanup-failure', contentType: 'text/plain', body: Buffer.from(sentinel) },
      { name: 'cleanup-failure', contentType: 'text/plain', body: Buffer.from('[R02:DELETE_TRANSPORT]') },
      { name: sentinel, contentType: 'text/plain', body: Buffer.from(sentinel) },
    ],
  });
  expect(stdout).toEqual(['[R02:WORKER_OUTPUT_SUPPRESSED]']);
  expect(stderr).toEqual([
    '[R02:RUNNER_FAILURE]',
    '[R02:WORKER_OUTPUT_SUPPRESSED]',
    'verification [R02:TEST_FAILURE]',
    'verification [R02:ASSERTION,DELETE_TRANSPORT]',
    'verification cleanup [R02:TEST_FAILURE]',
    'verification cleanup [R02:DELETE_TRANSPORT]',
  ]);
  expect([...stdout, ...stderr].join('\n')).not.toContain(sentinel);
});

test('RV-03 emitted diagnostic probe', async ({}, info) => {
  const raw = new Error(`Bearer ${sentinel}`, { cause: new Error(sentinel) });
  const target = new SyntheticTarget({ deleteError: raw });
  const api = new Lifecycle('API-USERS-009', target, target.newAccount());
  await expect(runScenario(api, info.attach.bind(info), async request => {
    request.assertCreateStatus(await request.create(payload));
  })).rejects.toMatchObject({ primary: 'DELETE_TRANSPORT' });
  expect(methods(target)).toEqual([['POST', 'users'], ['DELETE', 'users/16']]);
  process.stdout.write(`probe ${sentinel}\n`);
  process.stderr.write(`probe Bearer ${sentinel}\n`);
  test.fail();
  throw new Error(`Ordinary test error ${sentinel}`, { cause: raw });
});

test('RV-04 and RV-10 preserve assertion, cleanup and attachment emission failures', async () => {
  const target = new SyntheticTarget({ deleteStatus: 429 });
  const before = target.state();
  const api = new Lifecycle('API-USERS-009', target, target.newAccount());
  const attachments: string[] = [];
  await expect(runScenario(api, async (_, attachment) => {
    attachments.push(attachment.body);
    throw new Error(sentinel);
  }, async request => {
    request.assertCreateStatus(await request.create(payload));
    expect('actual').toBe('expected');
  })).rejects.toMatchObject({ primary: 'ASSERTION', secondary: 'DELETE_RATE_LIMITED', attachment: 'ATTACHMENT_FAILED' });
  expect(attachments).toEqual(['[R02:DELETE_RATE_LIMITED]']);
  expect(methods(target)).toEqual([['POST', 'users'], ['DELETE', 'users/16']]);
  expect(createdIds(target, before)).toEqual([16]);
});

for (const status of [201, 202]) {
  test(`RV-05/06 creation status ${status} protects ownership before the primary assertion`, async () => {
    const target = new SyntheticTarget({ postStatus: status });
    const before = target.state();
    const api = new Lifecycle('API-USERS-009', target, target.newAccount());
    let ownershipAtCreate: ReturnType<SyntheticTarget['ownership']> | undefined;
    let failingAssertion: 'status' | 'payload' | undefined;
    await expect(runScenario(api, discardAttachment, async request => {
      const response = await request.create(payload);
      ownershipAtCreate = target.ownership();

      failingAssertion = 'status';
      request.assertCreateStatus(response);
      failingAssertion = undefined;

      const { name } = await response.json();
      expect(name).toBe(payload.name);
      failingAssertion = 'payload';
      expect(name).toBe('different name');
      failingAssertion = undefined;
    })).rejects.toMatchObject({ primary: 'ASSERTION' });
    expect(methods(target)).toEqual([['POST', 'users'], ['DELETE', 'users/16']]);
    const [post] = target.calls();
    expect(ownershipAtCreate).toEqual([{ id: 16, ...post.context, operation: post.operation }]);
    expect(failingAssertion).toBe(status === 201 ? 'payload' : 'status');
    expect(createdIds(target, before)).toEqual([]);
  });
}

for (const creation of ['lost', 'malformed', 'absent-id', 'invalid-id', 'unrelated-id'] as const) {
  test(`RV-07/09 ${creation} blocks subsequent account mutations and preserves unrelated state`, async () => {
    const target = new SyntheticTarget({ creation });
    const before = target.state();
    const account = target.newAccount();
    const api = new Lifecycle('API-USERS-009', target, account);
    const sentinelBefore = before.find(user => user.id === unrelatedId);
    const outcome = {
      lost: { primary: 'CREATE_TRANSPORT', secondary: 'CREATE_UNRESOLVED' },
      malformed: { primary: 'RESPONSE_INVALID', secondary: 'CREATE_UNRESOLVED' },
      'absent-id': { primary: 'OWNERSHIP_UNVERIFIED' },
      'invalid-id': { primary: 'OWNERSHIP_UNVERIFIED' },
      'unrelated-id': { primary: 'OWNERSHIP_UNVERIFIED' },
    }[creation];
    await expect(runScenario(api, discardAttachment, async request => {
      const response = await request.create(payload);
      request.assertCreateStatus(response);
      await response.json();
    })).rejects.toMatchObject(outcome);
    const next = new Lifecycle('API-USERS-010', target, account);
    await expect(runScenario(next, discardAttachment, async request => {
      await request.create(payload);
    })).rejects.toMatchObject({ primary: 'MUTATION_BLOCKED' });
    expect(methods(target)).toEqual([['POST', 'users']]);
    expect(createdIds(target, before)).toEqual([16]);
    expect(target.state().find(user => user.id === unrelatedId)).toEqual(sentinelBefore);
  });
}

const negativePosts: ReadonlyArray<{
  id: 'API-AUTH-001' | 'API-AUTH-002' | 'API-USERS-007' | 'API-USERS-008';
  data: UserData; identity: string;
}> = [
  { id: 'API-AUTH-001', data: payload, identity: 'missing' },
  { id: 'API-AUTH-002', data: payload, identity: 'invalid' },
  { id: 'API-USERS-007', data: { name: payload.name, gender: payload.gender }, identity: 'synthetic' },
  { id: 'API-USERS-008', data: { ...payload, gender: 'invalid-value' }, identity: 'synthetic' },
];

for (const { id, data, identity } of negativePosts) {
  for (const recoverable of [true, false]) {
    test(`RV-08 ${id} unexpected success, recoverable=${recoverable}`, async () => {
      const target = new SyntheticTarget({
        postStatus: 201,
        creation: recoverable || identity !== 'synthetic' ? undefined : 'unrelated-id',
        allowNegativeRecovery: recoverable,
      });
      const before = target.state();
      const account = target.newAccount();
      const api = new Lifecycle(id, target, account);
      const unrelatedBefore = before.find(user => user.id === unrelatedId);
      await expect(runScenario(api, discardAttachment, async request => {
        request.assertCreateStatus(await request.create(data));
      })).rejects.toMatchObject({
        primary: 'ASSERTION',
        secondary: recoverable ? undefined : 'OWNERSHIP_UNVERIFIED',
      });
      expect(target.calls().map(call => call.identity)).toEqual(recoverable ? [identity, 'synthetic'] : [identity]);
      expect(methods(target)).toEqual(recoverable ? [['POST', 'users'], ['DELETE', 'users/16']] : [['POST', 'users']]);
      expect(createdIds(target, before)).toEqual(recoverable ? [] : [16]);
      expect(target.state().find(user => user.id === unrelatedId)).toEqual(unrelatedBefore);
      if (!recoverable) {
        const next = new Lifecycle('API-USERS-009', target, account);
        await expect(next.create(payload)).rejects.toMatchObject({ primary: 'MUTATION_BLOCKED' });
        expect(methods(target)).toHaveLength(1);
      }
    });
  }
}

const cleanupCases = [
  { status: 204, visible: false, issue: undefined, stillPresent: false },
  { status: 404, visible: true, issue: undefined, stillPresent: false },
  { status: 404, visible: false, issue: 'DELETE_VISIBILITY_UNKNOWN', stillPresent: true },
  { status: 403, visible: false, issue: 'DELETE_FORBIDDEN', stillPresent: true },
  { status: 429, visible: false, issue: 'DELETE_RATE_LIMITED', stillPresent: true },
  { status: undefined, visible: false, issue: 'DELETE_TRANSPORT', stillPresent: true },
];

for (const { status, visible, issue, stillPresent } of cleanupCases) {
  test(`RV-10/11 cleanup ${status ?? 'transport exception'} visibility=${visible}`, async () => {
    const target = new SyntheticTarget({
      deleteStatus: status, deleteVisibleAbsent: visible,
      deleteError: status === undefined ? new Error(`Bearer ${sentinel}`) : undefined,
    });
    const before = target.state();
    const account = target.newAccount();
    const api = new Lifecycle('API-USERS-009', target, account);
    const attachments: string[] = [];
    const result = runScenario(api, async (_, attachment) => { attachments.push(attachment.body); }, async request => {
      request.assertCreateStatus(await request.create(payload));
    });
    if (issue) {
      await expect(result).rejects.toMatchObject({ primary: issue });
      expect(attachments).toEqual([`[R02:${issue}]`]);
      await expect(new Lifecycle('API-USERS-009', target, account).create(payload))
        .rejects.toMatchObject({ primary: 'MUTATION_BLOCKED' });
    } else {
      await expect(result).resolves.toBeUndefined();
      expect(attachments).toEqual([]);
    }
    expect(methods(target)).toEqual([['POST', 'users'], ['DELETE', 'users/16']]);
    expect(createdIds(target, before)).toEqual(stillPresent ? [16] : []);
  });
}

test('RV-11 API-USERS-012 body assertion after 204 cannot cause duplicate DELETE', async () => {
  const target = new SyntheticTarget({ deleteBody: 'unexpected body' });
  const before = target.state();
  const api = new Lifecycle('API-USERS-012', target, target.newAccount());
  await expect(runScenario(api, discardAttachment, async request => {
    const response = await request.create(payload);
    request.assertCreateStatus(response);
    const deleted = await request.deleteOwned((await response.json()).id);
    expect(deleted.status()).toBe(204);
    await assertEmptyDeleteBody(deleted);
  })).rejects.toMatchObject({ primary: 'ASSERTION', secondary: undefined });
  expect(methods(target)).toEqual([['POST', 'users'], ['DELETE', 'users/16']]);
  expect(createdIds(target, before)).toEqual([]);
});

test('RV-12 parallel contexts have independent owners and reject cross-context deletion', async () => {
  const target = new SyntheticTarget();
  const before = target.state();
  const left = new Lifecycle('API-USERS-009', target, target.newAccount());
  const right = new Lifecycle('API-USERS-009', target, target.newAccount());
  const [a, b] = await Promise.all([
    left.create({ ...payload, email: left.email('parallel') }),
    right.create({ ...payload, email: right.email('parallel') }),
  ]);
  const [first, second] = await Promise.all([a.json(), b.json()]);
  expect(first.email).not.toBe(second.email);
  const owners = target.ownership();
  expect(owners[0].execution).not.toBe(owners[1].execution);
  expect(owners[0].account).not.toBe(owners[1].account);
  expect(owners[0].operation).not.toBe(owners[1].operation);
  await expect(left.deleteOwned(second.id)).rejects.toMatchObject({ primary: 'MUTATION_BLOCKED' });
  expect(methods(target)).toEqual([['POST', 'users'], ['POST', 'users']]);
  await Promise.all([left.finish(), right.finish()]);
  const deletes = target.calls().filter(call => call.method === 'DELETE');
  expect(deletes.map(call => [call.path, call.context.execution, call.operation])).toEqual(
    owners.map(owner => [`users/${owner.id}`, owner.execution, owner.operation]));
  expect(createdIds(target, before)).toEqual([]);
});

test('RV-12 an unresolved account permits only bounded cleanup of another proven resource', async () => {
  const target = new SyntheticTarget({ postStatus: 201 });
  const before = target.state();
  const account = target.newAccount();
  const owned = new Lifecycle('API-USERS-009', target, account);
  const known = await (await owned.create(payload)).json();
  await new Lifecycle('API-AUTH-001', target, account).create(payload);
  await expect(owned.deleteOwned(known.id)).rejects.toMatchObject({ primary: 'MUTATION_BLOCKED' });
  await expect(owned.finish()).resolves.toBeUndefined();
  expect(methods(target)).toEqual([['POST', 'users'], ['POST', 'users'], ['DELETE', 'users/16']]);
  expect(createdIds(target, before)).toEqual([17]);
});

test('RV-12 unresolved account does not block a different synthetic account', async () => {
  const target = new SyntheticTarget({ allowNegativeRecovery: false, postStatus: 201 });
  const before = target.state();
  const account = target.newAccount();
  await new Lifecycle('API-AUTH-001', target, account).create(payload);
  await expect(new Lifecycle('API-USERS-009', target, account).create(payload))
    .rejects.toMatchObject({ primary: 'MUTATION_BLOCKED' });
  const separate = new Lifecycle('API-USERS-009', target, target.newAccount());
  await runScenario(separate, discardAttachment, async request => {
    request.assertCreateStatus(await request.create(payload));
  });
  const [blockedOwner, separateOwner] = target.ownership();
  expect(blockedOwner.account).not.toBe(separateOwner.account);
  expect(methods(target)).toEqual([['POST', 'users'], ['POST', 'users'], ['DELETE', 'users/17']]);
  expect(createdIds(target, before)).toEqual([16]);
});

test('RV-13/14 project selectors match an independent 5/2/8 inventory', async () => {
  const expected = {
    public: ['API-USERS-001', 'API-USERS-002', 'API-USERS-004', 'API-USERS-005', 'API-USERS-006'],
    'negative-auth': ['API-AUTH-001', 'API-AUTH-002'],
    'token-required': [
      'API-USERS-003', 'API-USERS-007', 'API-USERS-008', 'API-USERS-009',
      'API-USERS-010', 'API-USERS-011', 'API-USERS-012', 'API-CRUD-001',
    ],
  } as const;
  const ids = Object.values(expected).flat();
  expect(new Set(ids).size).toBe(15);
  for (const group of Object.keys(expected) as (keyof typeof expected)[]) {
    expect(scenarioGroups[group]).toEqual(expected[group]);
    expect(ids.filter(id => scenarioSelection(group).test(`${id} - original`))).toEqual(expected[group]);
  }
  const target = new SyntheticTarget();
  const api = new Lifecycle('API-USERS-001', target, target.newAccount());
  expect((await api.get('users')).status()).toBe(200);
  expect(target.calls().map(call => [call.method, call.identity])).toEqual([['GET', 'public']]);
  await expect(api.create(payload)).rejects.toMatchObject({ primary: 'MUTATION_BLOCKED' });
  expect(target.calls()).toHaveLength(1);
});

test('RV-15/17 default, unknown or conflicting modes and alternative runner routes fail closed', async ({}, info) => {
  const target = new SyntheticTarget();
  for (const mode of [undefined, '', 'live', 'synthetic,live']) {
    expect(() => assertSyntheticMode(mode)).toThrow('[R02:ADMISSION_REFUSED]');
  }
  expect(() => new Lifecycle('API-USERS-009', target, 'unrecognized-account'))
    .toThrow('[R02:ADMISSION_REFUSED]');
  expect(() => assertSyntheticRoute({ ...info.config, configFile: undefined }, info.project))
    .toThrow('[R02:ADMISSION_REFUSED]');
  expect(() => assertSyntheticRoute({ ...info.config, reporter: [['list']] }, info.project))
    .toThrow('[R02:ADMISSION_REFUSED]');
  expect(() => assertSyntheticRoute(info.config, { ...info.project, retries: 1 }))
    .toThrow('[R02:ADMISSION_REFUSED]');
  for (const flag of ['--reporter=json', '--ui', '--debug', 'run-test-server']) {
    expect(() => assertSafeLauncher([flag], undefined, undefined)).toThrow('[R02:ADMISSION_REFUSED]');
  }
  expect(() => assertSafeLauncher([], 'json', undefined)).toThrow('[R02:ADMISSION_REFUSED]');
  expect(target.calls()).toEqual([]);
});

test('RV-16 actual workflow source has only a disabled manual job and no permissions', async () => {
  const workflow = readFileSync(resolve(__dirname, '../.github/workflows/api-tests.yml'), 'utf8');
  expect(workflow).toMatch(/^on: \[workflow_dispatch\]\r?$/m);
  expect(workflow).toMatch(/^permissions: \{\}\r?$/m);
  expect(workflow.split(/\r?\n/).filter(line => /^ {2}\w+:/.test(line))).toEqual(['  disabled:']);
  expect(workflow).toContain('if: ${{ false }}');
  expect(workflow.split(/\r?\n/).filter(line => /\brun:/.test(line))).toEqual(['      - run: exit 0']);
  expect(workflow).not.toMatch(/pull_request|secrets\.|uses:|checkout|npm/i);
  for (const mode of [undefined, 'pull_request', 'workflow_dispatch', 'live']) {
    expect(() => assertSyntheticMode(mode)).toThrow('[R02:ADMISSION_REFUSED]');
  }
});
