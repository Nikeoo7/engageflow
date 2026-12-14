# ADR 024: Rules and interventions data model

## Status

Accepted

## Context

A business owner defines rules ("on /pricing for 30 seconds, show this message"). The server decides
when a visitor matches, and records every time a rule fires. Milestones 5 and 6 will add more
kinds of actions (a lead form, chat).

## Decision

- **Two tables.** `rules` holds the definition. `interventions` holds one row per rule firing for a visit.
- **The condition is real columns** (`path_match`, `path`, `min_seconds_on_page`), because the engine
  and later reports filter by them.
- **The action is a JSON column** validated by a zod union on `type` (`ruleActionSchema`). New action
  types are a code change, not a migration. The repository parses the JSON on every read, so a bad row
  fails on the server instead of in a visitor's browser.
- **"Once per visit" is a database rule:** a unique `(rule_id, session_id)`. The repository inserts
  with "do nothing on conflict" and reports whether it created the row, so two simultaneous checks
  cannot both show the message. (The same technique makes event retries safe, ADR 018.)
- **Outcomes are timestamps** (`shown_at`, `clicked_at`, `dismissed_at`), not a status column. A visitor
  can both see and click, and timestamps cannot drift out of step with each other. The first report wins.
- **Tenant checks in the repository.** Foreign keys do not stop a rule of one workspace being attached to a
  visit of another, so `tryCreate` checks both against the workspace, and `markOutcome` is scoped to the
  visit that reports.
- **Deleting a rule deletes its history** (`ON DELETE CASCADE`). Simpler than soft deletes. A
  disabled rule keeps its numbers, and the dashboard will say so.
- **Limits live in contracts:** 20 rules per workspace, text length caps, `http(s)` button links only.

## Alternatives considered

- **A status enum on interventions:** one state can hide that a message was both shown and clicked.
- **Keeping "already fired" in memory:** lost on restart, and wrong when there are several servers.
- **Soft-deleting rules:** keeps history, but every query must then remember to filter them out.
- **A separate table per action type:** strict, but every new action means a migration.

## Consequences

- The engine will read the enabled rules often (on heartbeats). A short-lived cache can be added in
  task 4.3 if it shows up as load, without changing the repository's interface.
- JSON gives up database-level checks on the action's shape. The schema check in code replaces them.
