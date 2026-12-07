# Automation Scope

## Objective

Define which manually validated GoREST API scenarios should be automated with Playwright and which should remain manual or exploratory.

## Execution Groups

| Group | Original scenario IDs |
|---|---|
| Public GET | API-USERS-001, 002, 004, 005, 006 |
| Negative-auth POST | API-AUTH-001, 002 |
| Token-required | API-USERS-003, 007, 008, 009, 010, 011, 012 and API-CRUD-001 |

The group names describe the GoREST scenarios. The local synthetic route models the authentication cases with in-process identities. API-USERS-003 is token-required because its setup creates and deletes a user. The separate verification project exercises the safety controls and is outside the 15-scenario inventory.

## Automated Scenarios

### High Priority Coverage

- `API-USERS-001` - Retrieve users collection
- `API-USERS-002` - Retrieve existing user by ID
- `API-USERS-003` - Retrieve nonexistent user by ID
- `API-AUTH-001` - Create user without authentication
- `API-AUTH-002` - Create user with invalid bearer token
- `API-USERS-007` - Create user without required email
- `API-USERS-008` - Create user with invalid gender value
- `API-USERS-009` - Create authenticated user
- `API-USERS-010` - Partially update authenticated user
- `API-USERS-011` - Fully update authenticated user with PUT
- `API-USERS-012` - Delete authenticated user
- `API-CRUD-001` - Complete authenticated user lifecycle

## Secondary Coverage

- `API-USERS-004` - Retrieve users with pagination parameters
- `API-USERS-005` - Filter users by active status
- `API-USERS-006` - Filter users by female gender

These scenarios are useful for regression coverage but depend more heavily on the current state of the shared public dataset.

## Not Planned for Automation

The manually observed behavior above the documented pagination limit is not planned for automation because the response behavior was inconsistent during exploration and is not sufficiently stable to use as a deterministic automated expectation.

See `EXP-USERS-007` in `docs/exploration-log.md`.

## Automation Principles

- automated assertions must be based on confirmed manual evidence;
- dynamic public user IDs must not be hardcoded;
- synthetic writes use per-execution identifiers and operation-bound ownership;
- authenticated scenarios use a synthetic identity without loading credentials;
- cleanup gets one attempt for a proven owned resource and records unresolved outcomes;
- unresolved outcomes block later mutations in the same synthetic account;
- tests should not depend on execution order;
- stable response properties should be asserted instead of volatile public data;
- automation should remain readable and maintainable.
