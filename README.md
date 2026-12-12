<p align="center">
  <img src="./assets/project-banner.svg" width="100%" alt="REST API Playwright Testing — API Automation and Reliability">
</p>

<h3>Project Overview<br><img src="./assets/divider.svg" width="100%" alt=""></h3>

How can API tests verify not only HTTP responses, but also state changes, failure handling and the ownership of test data?

This learning project explores that question through 15 Playwright and TypeScript scenarios based on manually explored GoREST Users API behavior. The accepted implementation uses an in-process synthetic transport rather than a live API.

**Showcase scope:** Code and evidence walkthrough only. Execution is suspended outside separately approved synthetic verification. Do not run against GoREST or re-enable GitHub Actions.

<h3>QA Engineering Focus<br><img src="./assets/divider.svg" width="100%" alt=""></h3>

- **API behavior:** positive and negative scenarios, HTTP status checks, authentication, required fields and enum validation.
- **State verification:** CRUD operations, independent follow-up requests to check persisted updates and deletion.
- **Test data lifecycle:** ownership-aware tracking, bounded cleanup and fail-closed handling of uncertain creation outcomes.
- **Diagnostic safety:** structured, redacted reporting and verification of execution boundaries.
- **Traceability:** links between manual exploration, documented test cases and automated scenarios.

**Scenario coverage** — 6 read operations · 4 authentication/validation · 4 write operations · 1 CRUD lifecycle.

The execution selection is a separate grouping: 5 public GET, 2 negative-authentication POST and 8 token-required scenarios. The deletion-to-404 case belongs to the token-required group. Negative authentication and validation POSTs may unexpectedly succeed; the synthetic lifecycle handles these cases.

<h3>Verification Highlights<br><img src="./assets/divider.svg" width="100%" alt=""></h3>

Results accepted for [the synthetic verification revision](https://github.com/Yeromenko-Kateryna/rest-api-playwright-testing/tree/2c457ac855f9fa6d0a15195b71b345223d7c53e8):

- **15/15** original API scenarios passed in a controlled offline Linux environment.
- **31** separate safety verification cases: 30 ordinary passes and one intentional expected-failure probe.
- **9/9** candidate-level refusal cases verified within the controlled environment, with supervisor exclusion of unauthorized invocation routes.

These are distinct verification categories, not a combined count of ordinary passing tests. The cumulative S3 result was accepted across two authorized segments (13/13 mandatory invocation types, with limitations). Earlier failed and incomplete attempts remain part of the evidence history.

The [historical CI run](https://github.com/Yeromenko-Kateryna/rest-api-playwright-testing/actions/runs/33067458249/job/98500988549) reported 15 passed, zero failed and zero skipped on 27 August 2026 at revision `e7f1a692c73da00eb89d7d4f1022bd8bb830ed88`. Retry evidence is unavailable; a historical failed first attempt is retained. The successful run is not CI evidence for the accepted synthetic revision.

> **Evidence boundary:** No fresh live GoREST execution or current-revision CI execution was performed. The accepted offline verification does not establish live API reliability, complete security or production readiness.

<h3>Explore the Project<br><img src="./assets/divider.svg" width="100%" alt=""></h3>

**Test design and traceability**

- [Test Plan](./docs/test-plan.md) — objectives, scope, risks and exit criteria.
- [Exploration Log](./docs/exploration-log.md) — historical manual GoREST observations.
- [Manual Test Cases](./docs/test-cases.md) — 15 documented scenarios.
- [Manual Test Results](./docs/test-results.md) — historical manual evidence, not the synthetic verification results.
- [Automation Scope](./docs/automation-scope.md) — coverage and boundaries; shared public dataset assumptions refer to the historical GoREST context.

**Test implementation**

- [Read scenarios](./tests/users-read.spec.ts) — collections, individual users, 404, pagination and filters.
- [Authentication and validation](./tests/users-auth-validation.spec.ts) — missing/invalid authentication and invalid input.
- [Write scenarios](./tests/users-write.spec.ts) — create, update and delete.
- [Lifecycle scenario](./tests/users-lifecycle.spec.ts) — create, retrieve, update, verify persisted changes, delete and verify 404.
- [Safety verification source](./verification/r02-safety.synthetic.spec.ts) — synthetic verification case definitions, not an execution report.

**Execution controls**

- [Lifecycle and cleanup helpers](./tests/helpers) — resource tracking, cleanup and diagnostic handling.
- [Synthetic configuration](./verification/playwright.synthetic.config.ts) and [workflow source](./.github/workflows/api-tests.yml) — scoped execution boundaries.

<h3>Technology Stack<br><img src="./assets/divider.svg" width="100%" alt=""></h3>

`Playwright` `TypeScript` `Node.js` `REST API` `Git` `GitHub Actions`

<h3>Scope &amp; Limitations<br><img src="./assets/divider.svg" width="100%" alt=""></h3>

The portfolio is presented as an offline, synthetic-only case study. No live endpoint or credential loader is provided by the accepted implementation. Default entrypoints refuse execution; any separately approved verification requires environment admission. Keep the existing repository-wide Actions suspension in place.

The synthetic ownership model is not a guarantee of remote resource cleanup. Captured diagnostic streams and retained files were checked, not every possible transient output. Historical credential exposure, old diagnostics, external copies and orphaned live records remain unknown. No historical incident was established; absence of an incident was not proven.

<details>
<summary><strong>Technical controls and detailed verification history</strong></summary>

### Execution and lifecycle controls

The dedicated synthetic configuration requires exactly `R02_MODE=synthetic`, the configured redacted reporter and the fixture-only transport. Its projects select the public, negative-authentication, token-required and separate verification cases. These are configuration properties, not authorization or instructions to execute the suite.

Creation attempts are recorded before dispatch. Cleanup requires a resource ID backed by the fake target's ownership record for the same account, execution and operation. Unresolved creation outcomes block further ordinary mutations for that synthetic account. DELETE confirmation is registered before later assertions, and cleanup attempts are bounded to one. Termination can still prevent cleanup. Cross-process live execution safety is not established.

The redacted reporter emits structured categories and suppresses raw worker output. The intended synthetic route disables traces, video and screenshots. RV-03 verification supports diagnostic sanitization against synthetic sentinel probes in captured stdout/stderr and retained generated files; unobserved ordinary transient output versions were not scanned. The admitted probe included an intentional expected failure, cleanup reporting and worker-output suppression. Refusal checks were limited to candidate-level and supervisor-controlled routes. Unsupported direct invocation outside the admitted supervisor was not verified.

### Verification and CI history

S2/S3 synthetic evidence was independently accepted with limitations for revision `2c457ac855f9fa6d0a15195b71b345223d7c53e8`. The initial S3 recovery segment had a failed F2 export acceptance (scheduler warning and cleanup ordering); F3–F9 and the final dependency re-export were not run in that segment. A separately admitted continuation completed F2–F9, including restoration and final dependency re-export. The cumulative 13/13 invocation-type acceptance does not retroactively erase the initial failed/blocked attempts. Earlier observer and npm initialization failures, blocked continuation and denied access remain in the historical evidence. The isolated expected-failure probe repeats an existing verification case and is not an additional ordinary pass.

The accepted workflow source retains manual dispatch with an always-disabled job and empty permissions. Automatic mutation-capable triggers, checkout, project execution and secret injection are absent. Repository-wide Actions suspension (M01) was independently observed before and after the controlled publication on 7 December 2026, through 20:44:19 UTC. Four historical runs and five jobs across attempts were unchanged in those windows. The historical `v1.0.0` tag remains bound to `e7f1a692c73da00eb89d7d4f1022bd8bb830ed88`. Future settings and external execution routes are not established. Do not re-enable Actions.

### Accepted limitations

Six remediation findings were accepted closed, three with limitations: F-R02-001/003/007 with limitations and F-R02-002/004/005 within the synthetic scope. The original 23 historical D/L/P groups remain NOT_RUN; FF01 remains UNKNOWN and FF02–04 NOT_RUN. Fresh live GoREST and fresh GitHub Actions at the accepted revision remain NOT_RUN. Full executable JSON Schema/OpenAPI coverage, independent typecheck, complete sanitized CI evidence and current dependency advisory status are not established. Historical diagnostic copies, credential exposure or reuse, orphan resources, older refs continuity, clones/forks and external CI remain unknown. These results are not universal containment or safety guarantees.

Detailed acceptance is based on the recorded project audit; the private verification receipts are not published as repository artifacts. Public source links show the implementation and case definitions, not the private execution receipts.

</details>

<h3>About This Portfolio<br><img src="./assets/divider.svg" width="100%" alt=""></h3>

Personal learning project developed with substantial AI assistance, presented with revision-specific evidence and explicit limitations.

**Kateryna Yeromenko** · Junior QA Engineer / Test Automation

[Back to the QA portfolio](https://github.com/Yeromenko-Kateryna)
