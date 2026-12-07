# GoREST Playwright API Testing Portfolio

This repository contains 15 Playwright and TypeScript scenarios based on manually explored GoREST Users API behavior. The current local implementation restricts execution to an explicitly selected in-process synthetic transport. The manual case definitions remain the GoREST reference.

## Tech Stack

- Playwright and TypeScript
- Node.js
- Git and GitHub Actions
- Manual API exploration and test traceability

## Test Coverage

The authored scenarios describe the GoREST `/users` resource. The current execution path uses an in-process fake.

### Read Operations

- Retrieve users collection
- Retrieve an existing user by ID
- Verify `404 Not Found` for a deleted/nonexistent user
- Retrieve users using pagination parameters
- Filter users by active status
- Filter users by female gender

### Authentication and Validation

- Reject user creation without authentication
- Reject user creation with an invalid bearer token
- Reject user creation without required email
- Reject user creation with an invalid gender value

### Write Operations

- Create an authenticated user
- Partially update a user with `PATCH`
- Fully update a user with `PUT`
- Delete an authenticated user

### CRUD Lifecycle

- Create user
- Retrieve created user
- Partially update user
- Verify persisted update
- Delete user
- Verify deleted resource returns `404 Not Found`

### Coverage Summary

| Area | Automated Scenarios |
|---|---:|
| Read Operations | 6 |
| Authentication and Validation | 4 |
| Write Operations | 4 |
| CRUD Lifecycle | 1 |
| **Automated Total** | **15** |

```text
15 documented manual test cases
15 automated Playwright scenarios
```

---

## Execution and safety

| Selection | Original scenarios |
|---|---:|
| Public GET | 5 |
| Negative-auth POST | 2 |
| Token-required | 8 |

API-USERS-003 belongs to the token-required group because it creates and deletes a user before checking for HTTP 404. The two negative-auth POSTs can also create a resource if the expected rejection fails. The suite handles unexpected success for both of those scenarios and both validation POSTs.

Default Playwright and npm test entrypoints refuse execution. The dedicated synthetic Playwright configuration requires exactly `R02_MODE=synthetic`, the configured redacted reporter, and the fixture-only transport. Its projects select `public`, `negative-auth`, `token-required` and separate `verification` cases. The candidate has no live endpoint or credential loader. Any test execution, including selection checks and diagnostics verification, requires separate approval and environment admission.

The lifecycle records each creation attempt before dispatch. Cleanup requires a resource ID backed by the fake target's ownership record for the same account, execution and operation. An unresolved outcome blocks further ordinary mutations in that synthetic account. DELETE confirmation is registered before later assertions, and cleanup attempts are bounded to one. The fake ownership model does not establish GoREST ownership or a cross-process live execution policy. Termination can still prevent cleanup.

The redacted reporter emits structured categories and suppresses raw worker output. The intended synthetic route disables traces, video, and screenshots. Diagnostic output and runner behavior remain subject to controlled verification, including stdout, stderr, and any produced files.

The Actions workflow source allows only a manual dispatch with an always-disabled job and empty permissions. It contains no checkout, project execution, or secret injection. Effective remote Actions behavior remains unverified.

## Evidence and verification status

The retained historical CI record at `e7f1a692c73da00eb89d7d4f1022bd8bb830ed88` reported 15 passed, 0 failed and 0 skipped on 2026-08-27. Retry evidence is unavailable. This is a result for the historical revision. [Run 33067458249, job 98500988549](https://github.com/Yeromenko-Kateryna/rest-api-playwright-testing/actions/runs/33067458249/job/98500988549)

The remediation has static source evidence only. Runtime and historical D/L/P groups remain NOT_RUN. The new verification spec covers synthetic lifecycle and routing cases. An admitted runner must record actual selection and outcomes, capture both output streams and all produced files, and check the synthetic diagnostic sentinel and Bearer representation. The RV-03 reporter checks capture written diagnostics. The admitted runner probe should also show an expected failure, a cleanup category, and worker-output suppression with the sentinel absent from both streams and generated files. Default entrypoints and reporter overrides also require controlled refusal checks. Safety findings remain open pending independent review and accepted evidence.

## QA Documentation

### [Test Plan](docs/test-plan.md)

Project objective, scope, testing approach, risks, environment constraints, and exit criteria.

### [Exploration Log](docs/exploration-log.md)

Manually observed GoREST behavior used to establish evidence-based automated expectations.

### [Manual Test Cases](docs/test-cases.md)

Fifteen prioritized API scenarios with preconditions, requests, expected results, and automation status.

### [Manual Test Results](docs/test-results.md)

Manual execution results linked to exploration evidence.

### [Automation Scope](docs/automation-scope.md)

Implemented automation coverage, automation principles, and intentionally excluded unstable behavior.

---

## Author

Kateryna Yeromenko

GitHub: [Yeromenko-Kateryna](https://github.com/Yeromenko-Kateryna)
